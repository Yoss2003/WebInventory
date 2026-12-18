import { Component, DestroyRef, PLATFORM_ID, inject, signal } from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { UiSelectComponent } from '../../../shared/ui/components/ui-select/ui-select.component';
import { UiButtonDirective } from '../../../shared/ui/directives/ui-button.directive';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router, RouterModule, NavigationEnd } from '@angular/router';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { CompanyPublicService } from '../../services/companies';
import { CompanyThemeService } from '../../../shared/ui/services/company-theme.service';
import { InventoryService, InventorySummary } from '../../services/inventories';
import { InventoryContextService } from '../../services/inventory-context';
import { AccessService } from '../../services/access';
import { ToastService } from '../../../shared/toast/toast.service';
import { ApiCacheService } from '../../services/api-cache.service';
import { CompanyRegionalSettingsService } from '../../services/company-regional-settings';

interface SidebarGroup {
  id: string;
  title: string;
  icon: string;
  developerOnly?: boolean;
  items: {
    label: string;
    icon: string;
    route: string;
    adminOnly?: boolean;
    developerOnly?: boolean;
    permission?: string;
  }[];
}
@Component({
  selector:'app-main-layout', standalone:true,
  imports:[UiSelectComponent, UiButtonDirective, CommonModule,RouterModule,MatSidenavModule,MatToolbarModule,MatListModule,MatIconModule,MatSelectModule],
  templateUrl:'./main-layout.html',styleUrl:'./main-layout.scss'
})
export class MainLayoutComponent {
  private readonly authService=inject(AuthService);
  private readonly publicCompanies=inject(CompanyPublicService);
  private readonly companyTheme=inject(CompanyThemeService);
  private readonly inventoryApi=inject(InventoryService);
  private readonly inventoryContext=inject(InventoryContextService);
  private readonly accessApi=inject(AccessService);
  private readonly cacheService = inject(ApiCacheService);
  readonly companyLogoUrl = signal<string | null>(null);
  readonly companyName = signal('');
  private readonly toast=inject(ToastService);
  private readonly regionalSettings=inject(CompanyRegionalSettingsService);
  permissionCodes:string[]=[];
  inventories: InventorySummary[]=[];
  selectedInventoryId: number | null = null;
  loadingInventories = true;
  inventoryLoadFailed = false;
  generalInventoryExists = false;
  get noOperationalInventories(): boolean {
    return !this.loadingInventories && !this.inventoryLoadFailed && this.inventories.length === 0;
  }
  private readonly platform=inject(PLATFORM_ID);
  private readonly breakpointObserver = inject(BreakpointObserver);
  readonly isMobileViewport = signal(false);
  get isDeveloper(): boolean { return Number(this.authService.getSession()?.roleId) === 1; }
  get isAdmin(): boolean { return [1, 2].includes(Number(this.authService.getSession()?.roleId)); }
  canPermission(code: string): boolean {
    return this.isAdmin || this.permissionCodes.includes(code);
  }
  canAccessItem(item: SidebarGroup['items'][number]): boolean {
    return (!item.adminOnly || this.isAdmin) &&
      (!item.developerOnly || this.isDeveloper) &&
      (!item.permission || this.canPermission(item.permission));
  }
  groupVisible(group: SidebarGroup): boolean {
    return (!group.developerOnly || this.isDeveloper) &&
      group.items.some(item => this.canAccessItem(item));
  }
  private readonly router=inject(Router);
  private readonly destroyRef=inject(DestroyRef);
  readonly isSidebarOpen=signal(false);

  readonly menuGroups: SidebarGroup[] = [
    {
      id: 'catalogos',
      title: 'Catálogos',
      icon: 'layers',
      items: [
        { label: 'Artículos', icon: 'inventory_2', route: '/dashboard/articulos' },
        { label: 'Categorías', icon: 'category', route: '/dashboard/categorias' },
        { label: 'Catálogo general', icon: 'collections_bookmark', route: '/dashboard/catalogo-general' },
        { label: 'Gestión de clientes', icon: 'groups', route: '/dashboard/clientes', permission: 'VIEW_MASTER_INVENTORY' }
      ]
    },
    {
      id: 'movimientos',
      title: 'Movimientos',
      icon: 'swap_horiz',
      items: [
        { label: 'Entradas', icon: 'add_circle', route: '/dashboard/entradas' },
        { label: 'Salidas', icon: 'remove_circle', route: '/dashboard/salidas' },
        { label: 'Kárdex', icon: 'receipt_long', route: '/dashboard/kardex' },
        { label: 'Asignados', icon: 'assignment_ind', route: '/dashboard/asignaciones' },
        { label: 'Historial general', icon: 'history', route: '/dashboard/historial-general', adminOnly: true }
      ]
    },
    {
      id: 'herramientas',
      title: 'Herramientas',
      icon: 'build',
      items: [
        { label: 'Mis inventarios', icon: 'warehouse', route: '/dashboard/inventarios',
          permission: 'CREATE_INVENTORIES' },
        { label: 'Compartir', icon: 'group_add', route: '/dashboard/compartir-inventario' },
        { label: 'Consultas', icon: 'currency_exchange', route: '/dashboard/consultas' },
        { label: 'Reportes', icon: 'summarize', route: '/dashboard/reportes' },
        { label: 'Análisis', icon: 'query_stats', route: '/dashboard/analisis' }
      ]
    },
    {
      id: 'administracion',
      title: 'Administración',
      icon: 'admin_panel_settings',
      items: [
        { label: 'Facturación', icon: 'receipt_long', route: '/dashboard/facturacion', permission: 'MANAGE_MASTER_CATALOG' },
        { label: 'Diseño de documentos', icon: 'design_services', route: '/dashboard/diseno-documentos', permission: 'MANAGE_MASTER_CATALOG' },
        { label: 'Gestión de usuarios', icon: 'manage_accounts',
          route: '/dashboard/usuarios', permission: 'VIEW_USERS', adminOnly: true },
        { label: 'Gestión de personal', icon: 'badge',
          route: '/dashboard/personal', permission: 'VIEW_USERS', adminOnly: true },
        { label: 'Inventarios maestros', icon: 'inventory_2',
          route: '/dashboard/inventarios-maestros', developerOnly: true },
        { label: 'Gestión Dev', icon: 'admin_panel_settings',
          route: '/dashboard/gestion-dev', developerOnly: true }
      ]
    }
  ];

  readonly expandedGroup = signal(this.groupForRoute(this.router.url));
  readonly activeGroup = signal(this.groupForRoute(this.router.url));

  private groupForRoute(url: string): string {
    const path = url.split('?')[0].split('#')[0];
    if (path === '/dashboard/configuracion') return '';
    return this.menuGroups.find(group =>
      group.items.some(item => item.route === path)
    )?.id ?? 'catalogos';
  }

  toggleGroup(id: string): void {
    if (!this.isSidebarOpen()) {
      this.isSidebarOpen.set(true);
      this.expandedGroup.set(id);
      return;
    }

    this.expandedGroup.update(current => current === id ? '' : id);
  }

  readonly currentTitle=signal(this.resolveTitle(this.router.url));
  constructor(){
    this.breakpointObserver.observe('(max-width: 900px)')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(result => {
        this.isMobileViewport.set(result.matches);
        if (!result.matches) this.isSidebarOpen.set(false);
      });

    this.router.events.pipe(filter((event):event is NavigationEnd=>event instanceof NavigationEnd),takeUntilDestroyed(this.destroyRef))
    .subscribe(event => {
      this.currentTitle.set(this.resolveTitle(event.urlAfterRedirects));

      const group = this.groupForRoute(event.urlAfterRedirects);
      this.activeGroup.set(group);
      this.expandedGroup.set(group);
      this.isSidebarOpen.set(false);
    });
  }
  ngOnInit():void {
    const session = this.authService.getSession();
    this.regionalSettings.load().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.accessApi.me().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: access => { this.permissionCodes = access.permissions || []; },
      error: () => { this.permissionCodes = []; }
    });
    this.publicCompanies.getActiveCompanies().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: companies => {
        const company = companies.find(c => Number(c.id) === Number(session?.companyId));
        this.companyTheme.apply(company?.primaryColorHex);
        this.companyLogoUrl.set(this.publicCompanies.publicLogoUrl(company?.logoUrl));
        this.companyName.set(company?.businessName?.trim() || '');
      },
      error: () => {
        this.companyTheme.apply(null);
        this.companyLogoUrl.set(null);
        this.companyName.set('');
      }
    });
    this.inventoryApi.getInventories().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rows => {
        this.inventoryLoadFailed = false;
        this.generalInventoryExists = rows.some(i => i.isMaster && i.isActive);
        this.inventoryContext.initialize(rows, Number(session?.id) || 0);
        this.inventories = this.inventoryContext.options;
        this.selectedInventoryId = this.inventoryContext.activeInventoryId;
        this.loadingInventories = false;
      },
      error: () => {
        this.inventoryLoadFailed = true;
        this.loadingInventories = false;
        this.toast.error('No se pudieron cargar los inventarios.');
      }
    });
  }
  inventoryLabel(item: InventorySummary): string {
    const label = (item.alias || item.inventoryName || 'Sin nombre').trim();
    const normalized = label.toLocaleLowerCase('es');
    const duplicates = this.inventories.filter(inventory =>
      (inventory.alias || inventory.inventoryName || 'Sin nombre').trim().toLocaleLowerCase('es') === normalized
    ).length;
    return duplicates > 1 ? (item.inventoryName?.trim() || `${label} · ID ${item.id}`) : label;
  }

  selectInventoryById(value: number | string | null): void {
    const id = Number(value);
    if (!Number.isInteger(id) || id <= 0) return;
    if (id === this.selectedInventoryId || !this.inventoryContext.select(id)) return;

    this.selectedInventoryId = id;
    this.cacheService.clearAll();

    if (isPlatformBrowser(this.platform)) {
      const currentUrl = this.router.url;
      void this.router.navigateByUrl('/', { skipLocationChange: true }).then(() => {
        void this.router.navigateByUrl(currentUrl);
      });
    }
  }
  private resolveTitle(url:string):string {
    const segment=url.split('?')[0].split('/').filter(Boolean).pop() ?? '';
    if (segment === 'imprimir') return 'Impresión de comprobante';
    const titles:Record<string,string>={articulos:'Maestro de artículos',categorias:'Categorías',entradas:'Entradas de stock',salidas:'Salidas y ventas',asignaciones:'Artículos asignados','compartir-inventario':'Compartir inventario','gestion-dev':'Gestión Dev','usuarios':'Gestión de usuarios','personal':'Gestión de personal','clientes':'Gestión de clientes','inventarios-maestros':'Inventarios maestros','inventarios':'Gestión de inventarios','consultas':'Consultas SUNAT y cambio','historial-general':'Historial general','kardex':'Kárdex','catalogo-general':'Catálogo general','configuracion':'Configuración','facturacion':'Facturación','diseno-documentos':'Diseño de documentos','reportes':'Reportes','analisis':'Análisis'};
    return titles[segment] ?? 'Panel de gestión';
  }
  toggleSidebar():void {this.isSidebarOpen.update(open=>!open);}
  onSidebarClosed():void {
    this.isSidebarOpen.set(false);
  }
  logout():void {
    this.companyLogoUrl.set(null);
    this.companyTheme.reset();
    this.regionalSettings.reset();
    this.accessApi.clearCache();
    this.authService.logout();
    void this.router.navigate(['/login']);
  }
}
