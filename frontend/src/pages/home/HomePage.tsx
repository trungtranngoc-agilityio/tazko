import { Link, Navigate } from "react-router";
import { useMe } from "@/features/auth";
import { myCompanies } from "@/features/orgs";
import { errorText, t } from "@/shared/i18n";
import { useAsync } from "@/shared/lib/useAsync";
import { Icon } from "@/shared/ui/Icon";

// "/": open the person's first active company, or say they are in none yet.
export function HomePage() {
  const me = useMe();
  const [companies] = useAsync(myCompanies, "companies");

  if (companies.kind === "loading") {
    return (
      <p role="status" className="text-muted">
        {t("session.loading")}
      </p>
    );
  }
  if (companies.kind === "failed") return <p role="alert">{errorText(companies.code)}</p>;
  const first = companies.value.find((c) => c.status === "active");
  if (first) return <Navigate to={`/c/${first.slug}`} replace />;
  return (
    <div className="mx-auto mt-16 max-w-md text-center">
      <h1 className="text-lg font-semibold">{t("home.noCompany")}</h1>
      <p className="mt-2 text-sm text-muted">
        {t(me.is_super_admin ? "home.noCompanySuperAdmin" : "home.noCompanyHelp")}
      </p>
      {/* A super admin in no company still needs a way to the console, where companies are made. */}
      {me.is_super_admin && (
        <Link
          to="/admin"
          className="mt-5 inline-flex h-10 items-center gap-2 rounded-md bg-accent px-4 text-sm font-semibold text-white"
        >
          <Icon name="shield" className="size-4" />
          {t("nav.admin")}
        </Link>
      )}
    </div>
  );
}
