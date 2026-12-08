"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import { Camera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Avatar, Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import type { RiderProfile } from "@/types/database";
import { updateProfileAction, uploadAvatarAction, type ProfileFormState } from "../actions";

export function ProfileForm({
  fullName,
  phone,
  rider,
}: {
  fullName: string;
  phone: string | null;
  rider: RiderProfile | null;
}) {
  const [state, action, pending] = useActionState<ProfileFormState, FormData>(updateProfileAction, {});
  const toast = useToast();

  useEffect(() => {
    if (state.ok && state.message) toast.success(state.message);
    if (state.error) toast.error(state.error);
  }, [state, toast]);

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <Field label="Full name" htmlFor="fullName" error={state.fieldErrors?.fullName}>
        <Input id="fullName" name="fullName" defaultValue={fullName} autoComplete="name" required />
      </Field>
      <Field label="Phone" htmlFor="phone" error={state.fieldErrors?.phone} hint="Customers and chefs may call this number.">
        <Input id="phone" name="phone" type="tel" inputMode="tel" defaultValue={phone ?? ""} autoComplete="tel" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Vehicle" htmlFor="vehicleType" error={state.fieldErrors?.vehicleType}>
          <Select id="vehicleType" name="vehicleType" defaultValue={rider?.vehicle_type ?? ""}>
            <option value="">Not set</option>
            <option value="motorbike">Motorbike</option>
            <option value="scooter">Scooter</option>
            <option value="bicycle">Bicycle</option>
            <option value="car">Car</option>
          </Select>
        </Field>
        <Field label="Vehicle number" htmlFor="vehicleNumber" error={state.fieldErrors?.vehicleNumber}>
          <Input id="vehicleNumber" name="vehicleNumber" defaultValue={rider?.vehicle_number ?? ""} placeholder="LEA 1234" />
        </Field>
      </div>
      <Field label="City" htmlFor="city" error={state.fieldErrors?.city}>
        <Input id="city" name="city" defaultValue={rider?.city ?? ""} placeholder="Lahore" autoComplete="address-level2" />
      </Field>
      <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto sm:self-end">
        {pending ? <Spinner /> : null}
        {pending ? "Saving" : "Save changes"}
      </Button>
    </form>
  );
}

export function AvatarUploader({ name, src }: { name: string; src: string | null }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  function onChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Photo must be 2 MB or smaller.");
      event.target.value = "";
      return;
    }
    const formData = new FormData();
    formData.set("avatar", file);
    startTransition(async () => {
      const result = await uploadAvatarAction(formData);
      if (result.ok) toast.success(result.message);
      else toast.error(result.error);
      if (inputRef.current) inputRef.current.value = "";
    });
  }

  return (
    <div className="relative">
      <Avatar name={name} src={src} size="xl" />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={pending}
        aria-label="Change profile photo"
        className="absolute -right-1 -bottom-1 flex size-10 items-center justify-center rounded-full bg-forest-700 text-cream-50 shadow-lift ring-4 ring-white hover:bg-forest-800"
      >
        {pending ? <Spinner /> : <Camera className="size-5" />}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={onChange}
        tabIndex={-1}
      />
    </div>
  );
}
