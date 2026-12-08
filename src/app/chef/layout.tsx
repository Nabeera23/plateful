import { RoleShell } from "@/components/layout/role-shell";

export default function ChefLayout({ children }: LayoutProps<"/chef">) {
  return <RoleShell role="chef">{children}</RoleShell>;
}
