import { useTranslation } from "react-i18next";

function SkeletonBody() {
  return <>
    <div className="skeleton-tools" aria-hidden="true">
      <span className="skeleton-heading"></span>
      <span className="skeleton-toolbar"></span>
    </div>
    <div className="skeleton-card" aria-hidden="true">
      <div className="skeleton-langs">
        <span></span>
        <span></span>
        <span className="skeleton-lang-wide"></span>
      </div>
      <div className="skeleton-columns">
        <div className="skeleton-panel">
          <span className="skeleton-line"></span>
          <span className="skeleton-line skeleton-line-short"></span>
          <span className="skeleton-line"></span>
        </div>
        <div className="skeleton-panel skeleton-panel-soft">
          <span className="skeleton-line skeleton-line-short"></span>
          <span className="skeleton-line"></span>
        </div>
      </div>
    </div>
    <div className="skeleton-footer" aria-hidden="true">
      <span className="skeleton-status"></span>
      <span className="skeleton-action"></span>
    </div>
  </>;
}

export function WorkspaceContentSkeleton() {
  const { t } = useTranslation();
  return <div className="workspace-skeleton-content" role="status" aria-live="polite">
    <span className="sr-only">{t("v3.navigation.loading")}</span>
    <SkeletonBody />
  </div>;
}

export default function WorkspaceSkeleton() {
  const { t } = useTranslation();
  return <div className="workspace-skeleton" role="status" aria-live="polite">
    <span className="sr-only">{t("v3.navigation.loading")}</span>
    <header className="app-header" aria-hidden="true">
      <div className="shell workspace-header">
        <div className="workspace-heading">
          <span className="skeleton-block skeleton-toggle"></span>
          <span className="skeleton-block skeleton-brand"></span>
        </div>
        <nav className="workspace-primary-nav">
          <span className="skeleton-block skeleton-nav-pill"></span>
          <span className="skeleton-block skeleton-nav-pill"></span>
        </nav>
        <span className="skeleton-block skeleton-account"></span>
      </div>
    </header>
    <main className="shell main-content workspace-main" data-workbench aria-hidden="true">
      <SkeletonBody />
    </main>
  </div>;
}
