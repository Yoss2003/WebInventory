import { readdir, readFile } from 'node:fs/promises';
import { extname, join, relative } from 'node:path';

const root = process.cwd();
const appRoot = join(root, 'src', 'app');
const errors = [];

async function filesUnder(directory) {
  const found = [];
  async function walk(current) {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile() && extname(path) === '.html') found.push(path);
    }
  }
  await walk(directory);
  return found;
}

function addError(path, source, index, message) {
  const line = source.slice(0, index).split('\n').length;
  errors.push(`${relative(root, path)}:${line} ${message}`);
}

function classAttribute(tag) {
  return tag.match(/\bclass\s*=\s*["']([^"']*)["']/i)?.[1]?.split(/\s+/) ?? [];
}


function findNativeDialogInvocation(source) {
  const pattern = /(?:\bwindow\s*\.\s*(?:alert|confirm|prompt)|(?<![\w.$])(?:alert|confirm|prompt))\s*\(/g;

  for (const match of source.matchAll(pattern)) {
    const lineStart = source.lastIndexOf('\n', match.index) + 1;
    const lineEnd = source.indexOf('\n', match.index);
    const line = source.slice(lineStart, lineEnd === -1 ? source.length : lineEnd);

    // A class method declaration is not a call to the browser's native dialog.
    const methodDeclaration = /^\s*(?:(?:public|private|protected|static|override|async|readonly)\s+)*(?:get\s+|set\s+)?(?:alert|confirm|prompt)\s*\([^;]*\)\s*(?::\s*[^={]+)?\s*\{/.test(line);
    if (!methodDeclaration) return match;
  }

  return null;
}

function checkTemplate(path, source) {
  const buttonExceptions = new Set([
    'inv-info-button',             // Shared tooltip/information action
    'modal-shell__section-tab',    // Shared modal section navigation
    'menu-item',                   // Segmented navigation inside article editor
    'media-card',                  // Accessible media preview surface
    'line-chart-point',             // Focusable data-point control in the analytics chart
    'kardex-toggle'                 // Expand/collapse control for a Kárdex article group
  ]);

  for (const match of source.matchAll(/<button\b(?:"[^"]*"|'[^']*'|[^'">])*?>/gi)) {
    const tag = match[0];
    const classes = classAttribute(tag);
    const sharedAction = /\bappUiButton\s*=|\[\s*appUiButton\s*\]\s*=|\bappUiTableAction\s*=|\[\s*appUiTableAction\s*\]\s*=/.test(tag);
    const documentedSpecial = classes.some(value => buttonExceptions.has(value)) ||
      /\brole\s*=\s*["']tab["']/i.test(tag) && /\binv-secondary-tabs\b/.test(source) ||
      /\bmat-menu-item\b/.test(tag);
    if (!sharedAction && !documentedSpecial) {
      addError(path, source, match.index, 'button must use appUiButton/appUiTableAction or a documented specialized control.');
    }
    if (!/\btype\s*=\s*["'](?:button|submit|reset)["']/i.test(tag)) {
      addError(path, source, match.index, 'button must declare its type.');
    }
  }

  for (const match of source.matchAll(/<(?:input|textarea)\b(?:"[^"]*"|'[^']*'|[^'">])*?>/gi)) {
    const tag = match[0];
    const type = tag.match(/\btype\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase() ?? 'text';
    const nativeSpecial = ['checkbox', 'radio', 'file', 'hidden', 'submit', 'reset', 'button', 'color'].includes(type);
    const materialControl = /\bmatInput\b/.test(tag);
    const sharedControl = /\bappUiControl\b/.test(tag);
    if (!nativeSpecial && !materialControl && !sharedControl) {
      addError(path, source, match.index, `${type} control must use appUiControl or a documented Material control.`);
    }
  }

  for (const match of source.matchAll(/<select\b(?:"[^"]*"|'[^']*'|[^'">])*?>/gi)) {
    if (!/\bappUiControl\b/.test(match[0])) {
      addError(path, source, match.index, 'native select must use appUiControl; prefer app-ui-select for form selectors.');
    }
  }

  // Transient feedback belongs to ToastService, never to alert banners embedded in a page/modal.
  // The toast container itself owns the accessible alert/status roles for notifications.
  const templatePath = relative(root, path).replaceAll('\\', '/');
  const isToastContainer = templatePath === 'src/app/shared/toast/toast-container.html';
  if (!isToastContainer) {
    const inlineAlert = /<([a-z][\w:-]*)\b(?:\"[^\"]*\"|'[^']*'|[^'\">])*?\brole\s*=\s*[\"']alert[\"'][^>]*>/i.exec(source);
    if (inlineAlert) {
      addError(path, source, inlineAlert.index, 'transient errors and warnings must use ToastService, not inline role="alert" containers.');
    }

    const inlineFeedbackClass = /\bclass\s*=\s*["'][^"']*(?:field-error|error-text|unit-value-error|sale-credit-warning|transfer-error|feedback\s+error|field-help\s+warning|customer-type-discounts__error)[^"']*["']/i.exec(source);
    if (inlineFeedbackClass) {
      addError(path, source, inlineFeedbackClass.index, 'transient validation, error and warning copy must be delivered through ToastService, not embedded in the view.');
    }
  }
}

for (const path of await filesUnder(appRoot)) {
  checkTemplate(path, await readFile(path, 'utf8'));
}

for (const path of await filesUnder(appRoot)) {
  const source = await readFile(path, 'utf8');
  if (extname(path) === '.html') {
    const nativeDialog = findNativeDialogInvocation(source);
    if (nativeDialog) {
      addError(path, source, nativeDialog.index, 'native browser dialogs are prohibited; use ToastService/ConfirmationDialogService.');
    }
  }
}

const tsFiles = (await (async function walkTs(directory) {
  const found = [];
  async function walk(current) {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile() && path.endsWith('.ts') && !path.endsWith('.spec.ts')) found.push(path);
    }
  }
  await walk(directory);
  return found;
})(appRoot));

for (const path of tsFiles) {
  const source = await readFile(path, 'utf8');
  const nativeDialog = findNativeDialogInvocation(source);
  if (nativeDialog) {
    addError(path, source, nativeDialog.index, 'native browser dialogs are prohibited; use ToastService/ConfirmationDialogService.');
  }
  // ModalStandardService is the only adapter allowed to call MatDialog.open directly.
  const isModalService = relative(root, path).replaceAll('\\', '/') ===
    'src/app/shared/ui/services/modal-standard.service.ts';
  const directDialog = isModalService ? null : /\b(?:matDialog|dialog)\s*\.\s*open\s*\(/.exec(source);
  if (directDialog) {
    addError(path, source, directDialog.index, 'open dialogs through ModalStandardService.open/openTemplate.');
  }
}

if (errors.length) {
  console.error('UI standardization check failed:\n' + errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log('UI standardization check passed: shared controls, modal entry points, and native feedback are consistent.');
}
