/**
 * Server-side render smoke test.
 *
 * Every page is rendered in isolation and checked for two things:
 *  - it does not throw while rendering
 *  - it produces real content (not an empty shell)
 *
 * This catches the class of mistakes that only show up at runtime:
 * a missing translation key, an undefined component prop, a browser API
 * called during render.
 *
 * Run with: npm run test:smoke
 */
import type { ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { I18nProvider } from "../src/lib/i18n";
import { ToastProvider } from "../src/lib/toast";
import { CommandProvider } from "../src/lib/commands";
import { AppShell } from "../src/components/AppShell";
import WorkspacePage from "../src/pages/Workspace";
import QuickPrintPage from "../src/features/quickprint/QuickPrintPage";
import PriceDeskPage from "../src/features/pricedesk/PriceDeskPage";
import ResourcesPage from "../src/pages/Resources";
import SettingsPage from "../src/pages/Settings";
import SupportPage from "../src/pages/Support";
import AboutPage from "../src/pages/About";

const ROUTES = [
  { path: "/", element: <WorkspacePage />, expect: /Workspace/i },
  { path: "/print", element: <QuickPrintPage />, expect: /Quick Print/i },
  { path: "/price", element: <PriceDeskPage />, expect: /Price Desk/i },
  { path: "/resources", element: <ResourcesPage />, expect: /Resources/i },
  { path: "/settings", element: <SettingsPage />, expect: /Settings/i },
  { path: "/support", element: <SupportPage />, expect: /Support|Donate/i },
  { path: "/about", element: <AboutPage />, expect: /Rekaluna/i },
] as const;

function renderRoute(path: string, element: ReactElement) {
  return renderToString(
    <I18nProvider>
      <MemoryRouter initialEntries={[path]}>
        <CommandProvider navigate={() => {}} openModal={() => {}}>
          <ToastProvider>
            <AppShell onOpenModal={() => {}}>
              <Routes>
                <Route path={path} element={element} />
              </Routes>
            </AppShell>
          </ToastProvider>
        </CommandProvider>
      </MemoryRouter>
    </I18nProvider>,
  );
}

export function runSmokeTests(): { passed: number; failed: number } {
  let passed = 0;
  let failed = 0;

  for (const route of ROUTES) {
    try {
      const html = renderRoute(route.path, route.element);
      const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
      if (html.length < 800) throw new Error(`render produced only ${html.length} characters`);
      if (!route.expect.test(text)) throw new Error(`expected content matching ${route.expect} was not rendered`);
      passed += 1;
      console.log(`ok   ${route.path.padEnd(11)} ${html.length} chars`);
    } catch (error) {
      failed += 1;
      console.error(`FAIL ${route.path}: ${(error as Error).message}`);
    }
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  return { passed, failed };
}
