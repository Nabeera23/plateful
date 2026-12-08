import { RoleShell } from "@/components/layout/role-shell";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <RoleShell role="admin">{children}</RoleShell>;
}
