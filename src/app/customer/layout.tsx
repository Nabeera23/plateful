import { RoleShell } from "@/components/layout/role-shell";

export default function CustomerLayout({ children }: LayoutProps<"/customer">) {
  return <RoleShell role="customer">{children}</RoleShell>;
}
