import { Bike, ChefHat, HeartHandshake, Salad } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";

const roles = [
  { icon: Salad, title: "Customers", body: "Subscribe to homemade meals from chefs near you." },
  { icon: ChefHat, title: "Home chefs", body: "Cook from your kitchen and grow a loyal following." },
  { icon: Bike, title: "Riders", body: "Deliver warm meals across the city on your schedule." },
  { icon: HeartHandshake, title: "Community", body: "Share surplus meals with NGOs that need them." },
];

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col px-5 py-6">
      <header className="flex items-center justify-between">
        <Logo />
        <ButtonLink href="/login" variant="ghost" size="sm">
          Sign in
        </ButtonLink>
      </header>

      <section className="flex flex-1 flex-col justify-center gap-8 py-14">
        <p className="w-fit rounded-full bg-sage-100 px-3 py-1 text-sm font-semibold text-forest-700">
          Homemade, delivered
        </p>
        <h1 className="max-w-2xl text-5xl leading-[1.05] font-semibold md:text-6xl">
          Real home cooking, on your table every day.
        </h1>
        <p className="max-w-xl text-lg text-ink-500">
          Plateful connects you with home chefs in your neighbourhood through simple meal subscriptions.
        </p>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/signup" size="lg">
            Create an account
          </ButtonLink>
          <ButtonLink href="/login" variant="outline" size="lg">
            Sign in
          </ButtonLink>
        </div>
      </section>

      <section className="grid gap-3 pb-8 sm:grid-cols-2 lg:grid-cols-4">
        {roles.map(({ icon: Icon, title, body }) => (
          <div key={title} className="rounded-card border border-cream-200 bg-white p-5 shadow-soft">
            <Icon className="size-6 text-sage-600" />
            <h2 className="mt-3 text-lg font-semibold">{title}</h2>
            <p className="mt-1 text-sm text-ink-500">{body}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
