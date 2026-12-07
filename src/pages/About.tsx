import { useRef } from "react";
import { Icon } from "../lib/icons";
import { usePageMotion } from "../lib/motion";
import { useI18n } from "../lib/i18n";

export default function AboutPage() {
  const { t } = useI18n();
  const contentRef = useRef<HTMLDivElement>(null);
  usePageMotion(contentRef, "about");

  return (
    <div ref={contentRef} className="max-w-3xl mx-auto space-y-4">
      <header className="card p-6 md:p-7 flex items-center gap-4">
        <span
          className="w-14 h-14 rounded-xl flex items-center justify-center text-white text-xl shrink-0"
          style={{ background: "var(--brand)" }}
        >
          <Icon name="print" />
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">{t("aboutTitle")}</h1>
          <p className="text-sm text-muted mt-1">{t("aboutSubtitle")}</p>
          <p className="text-[11.5px] text-muted mt-1.5">
            {t("version")} {import.meta.env.VITE_APP_VERSION ?? "1.0.0"} · MIT
          </p>
        </div>
      </header>

      <section className="card p-5 md:p-6 space-y-3">
        <h2 className="font-semibold text-[15px] flex items-center gap-2">
          <Icon name="sparkles" className="text-[color:var(--brand-text)]" size="sm" />
          {t("whatIsRekaluna")}
        </h2>
        <p className="text-[14px] leading-relaxed text-[color:var(--ink)]">{t("aboutIntro")}</p>
        <p className="text-[14px] leading-relaxed text-[color:var(--ink)]">{t("whyCreatedBody")}</p>
      </section>

      <section className="card p-5 md:p-6">
        <h2 className="font-semibold text-[15px] flex items-center gap-2 mb-3">
          <Icon name="shield" className="text-[color:var(--brand-text)]" size="sm" />
          {t("philosophy")}
        </h2>
        <ul className="space-y-2.5 text-[13.5px] leading-relaxed">
          {[
            ["freeOpenSource", "mitBlurb"],
            ["privacyFriendly", "privacyBlurb"],
            ["localFirstTitle", "localFirstBlurb"],
            ["operatorTitle", "operatorBlurb"],
          ].map(([title, body]) => (
            <li key={title} className="flex gap-2.5">
              <Icon name="check" size="sm" className="mt-1 shrink-0 text-[color:var(--brand-text)]" />
              <span>
                <b>{t(title as never)}</b> {t(body as never)}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card p-5 md:p-6 space-y-3">
        <h2 className="font-semibold text-[15px] flex items-center gap-2">
          <Icon name="code" className="text-[color:var(--brand-text)]" size="sm" />
          {t("technology")}
        </h2>
        <p className="text-[14px] leading-relaxed text-[color:var(--ink)]">{t("technologyBody")}</p>
      </section>

      <section className="card p-5 md:p-6 space-y-3">
        <h2 className="font-semibold text-[15px] flex items-center gap-2">
          <Icon name="heart" className="text-[color:var(--brand-text)]" size="sm" />
          {t("contribute")}
        </h2>
        <p className="text-[14px] leading-relaxed text-[color:var(--ink)]">
          {t("contributeBody")} {t("openIssuePrompt")}{" "}
          <a
            className="inline-flex items-center gap-1 py-1 text-[color:var(--brand-text)] underline underline-offset-2 hover:no-underline"
            href="https://github.com/flessan/rekaluna-dev"
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub <Icon name="up-right-from-square" size="2xs" />
          </a>
          .
        </p>
      </section>

      <section className="card p-5 md:p-6 space-y-2">
        <h2 className="font-semibold text-[15px] flex items-center gap-2">
          <Icon name="file-pdf" className="text-[color:var(--brand-text)]" size="sm" />
          {t("license")}
        </h2>
        <p className="text-[14px] leading-relaxed text-[color:var(--ink)]">{t("licenseBody")}</p>
        <p className="text-xs text-muted">
          © {new Date().getFullYear()} Rekaluna contributors.
        </p>
      </section>
    </div>
  );
}
