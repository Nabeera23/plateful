import { PackageX } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";

export default function DeliveryNotFound() {
  return (
    <EmptyState
      icon={<PackageX className="size-5" />}
      title="Delivery not found"
      body="This delivery does not exist or is no longer assigned to you."
      action={
        <ButtonLink href="/rider/deliveries" size="md">
          Back to deliveries
        </ButtonLink>
      }
    />
  );
}
