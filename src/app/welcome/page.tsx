"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Copy, MessageCircle, Sparkles, Trash2 } from "lucide-react";
import { hasTabToken, UNAUTHORIZED_EVENT } from "@/lib/session";
import { onSectionChange, pushSection } from "@/lib/backStack";
import { categoryNames } from "@/lib/serviceGroups";
import ProfilePhotos from "../dashboard/_components/ProfilePhotos";
import {
  api, bookingFormLink, bookingShareText, errMsg, fieldCls, fmtMoney, labelCls, Btn, Card, Input, PRICING_UNITS, Select, Switch, Textarea,
  type Profile, type ServiceItem,
} from "../dashboard/_lib/ui";
import { useUsernameCheck } from "../dashboard/_lib/useUsernameCheck";
import { WELCOME_LATER_KEY } from "../dashboard/_lib/onboarding";
import { publicOrigin } from "@/lib/site";


const STEPS = [
  { key: "you", label: "Name & username", title: "What should clients call you?", sub: "Your name and username appear on your public page and in your booking link." },
  { key: "photos", label: "Logo & photos", title: "Add your logo and photos", sub: "A logo or profile picture, and up to 3 photos of your work." },
  { key: "about", label: "About you", title: "Tell clients about yourself", sub: "A short bio and the places you work." },
  { key: "services", label: "Services", title: "What do you offer?", sub: "Add a few services with prices. You can change them any time." },
  { key: "live", label: "Go live", title: "Share your booking link", sub: "Clients use this link to send you enquiries." },
] as const;
const LAST = STEPS.length - 1;

export default function WelcomePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const startStep = useRef(0);

  // The phone's back button goes to the previous step instead of leaving setup.
  useEffect(() => {
    onSectionChange((state) => {
      const n = (state as { bmaStep?: unknown } | null)?.bmaStep;
      setError("");
      setStep(typeof n === "number" ? n : startStep.current);
      window.scrollTo({ top: 0 });
    });
    return () => onSectionChange(null);
  }, []);

  const showToast = useCallback((m: string) => {
    setToast(m);
    setTimeout(() => setToast(""), 3000);
  }, []);

  const loadProfile = useCallback(async () => {
    const r = await api<{ profile: Profile; supportView?: boolean }>("/api/auth/me");
    if (r.status === 401) { router.replace("/login"); return null; }
    if (r.status === 403) { router.replace("/admin"); return null; }
    // A read-only support visit has nothing to set up.
    if (r.data?.supportView) { router.replace("/dashboard"); return null; }
    if (r.ok && r.data?.profile) setProfile(r.data.profile);
    return r.data?.profile ?? null;
  }, [router]);

  const loadServices = useCallback(async () => {
    const r = await api<{ services: ServiceItem[] }>("/api/services");
    if (r.ok) setServices(r.data?.services ?? []);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!(await hasTabToken())) { router.replace("/login"); return; }
      const [p] = await Promise.all([loadProfile(), loadServices()]);
      if (!cancelled && p) {
        const start = Math.min(Math.max(p.onboardingStep ?? 0, 0), LAST);
        startStep.current = start;
        setStep(start);
      }
    })();
    const onUnauthorized = () => router.replace("/login");
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => { cancelled = true; window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized); };
  }, [router, loadProfile, loadServices]);

  function goTo(next: number) {
    if (next === step) return;
    setError("");
    setStep(next);
    pushSection({ bmaStep: next });
    window.scrollTo({ top: 0 });
    void api("/api/onboarding", "PATCH", { step: next });
  }

  function finishLater() {
    sessionStorage.setItem(WELCOME_LATER_KEY, "1");
    router.replace("/dashboard");
  }

  async function finish() {
    const r = await api("/api/onboarding", "PATCH", { done: true });
    if (!r.ok) { setError(errMsg(r, "Could not finish setup")); return; }
    sessionStorage.removeItem(WELCOME_LATER_KEY);
    router.replace("/dashboard");
  }

  /** Every step's form registers its save here; Next runs it, Skip doesn't. */
  const [saver, setSaver] = useState<{ run: () => Promise<string | null> } | null>(null);
  const registerSave = useCallback((run: (() => Promise<string | null>) | null) => setSaver(run ? { run } : null), []);

  async function next() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const problem = saver ? await saver.run() : null;
      if (problem) { setError(problem); return; }
      if (step === LAST) await finish();
      else goTo(step + 1);
    } finally {
      setBusy(false);
    }
  }

  if (!profile) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-shringar-pattern">
        <Sparkles className="h-8 w-8 animate-pulse text-[#c8963e]" aria-label="Loading" />
      </div>
    );
  }

  const meta = STEPS[step];
  // A step counts as done when its information is already there, not just when it was visited.
  const filled: Record<(typeof STEPS)[number]["key"], boolean> = {
    you: (profile.onboardingStep ?? 0) > 0 || !!profile.onboardedAt,
    photos: !!profile.profileImage,
    about: !!profile.bio?.trim() && !!profile.city?.trim(),
    services: services.length > 0,
    live: !!profile.onboardedAt,
  };
  return (
    <div className="min-h-[100dvh] bg-shringar-pattern text-stone-900">
      {toast && (
        <div role="status" className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] left-1/2 z-[80] max-w-[90vw] -translate-x-1/2 rounded-2xl bg-stone-900 px-5 py-3 text-center text-sm font-semibold text-white shadow-xl md:bottom-6">
          {toast}
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-stone-200/70 bg-[#fdf8f3]/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 md:h-16 md:px-6">
          <span className="flex items-center gap-2 font-bold text-[#6b0f2b]"><Sparkles className="h-5 w-5 text-[#c8963e]" />Shringar Book</span>
          <button onClick={finishLater} className="min-h-10 rounded-xl px-3 text-sm font-semibold text-stone-600 hover:bg-stone-100">Finish later</button>
        </div>
        {/* Phones: progress under the header. */}
        <div className="px-4 pb-3 md:hidden">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#6b0f2b]">{meta.label}</span>
            <span className="text-stone-500">Step {step + 1} of {STEPS.length}</span>
          </div>
          <div className="mt-1.5 grid gap-1" style={{ gridTemplateColumns: `repeat(${STEPS.length}, 1fr)` }} aria-hidden>
            {STEPS.map((s, i) => <span key={s.key} className={`h-1 rounded-full ${i <= step ? "bg-[#6b0f2b]" : "bg-stone-200"}`} />)}
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-5xl gap-8 px-4 pb-32 pt-5 md:grid-cols-[13rem_1fr] md:px-6 md:pb-12 md:pt-10">
        {/* Tablets and up: every step, so they can jump around. */}
        <nav aria-label="Setup steps" className="hidden md:block">
          <p className={labelCls}>Set up your profile</p>
          <ol className="mt-3 space-y-1">
            {STEPS.map((s, i) => (
              <li key={s.key}>
                <button onClick={() => goTo(i)} aria-current={i === step ? "step" : undefined}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ${i === step ? "bg-[#6b0f2b]/10 font-semibold text-[#6b0f2b]" : "text-stone-600 hover:bg-stone-100"}`}>
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${filled[s.key] ? "bg-[#6b0f2b] text-white" : i === step ? "border-2 border-[#6b0f2b] text-[#6b0f2b]" : "border border-stone-300 text-stone-500"}`}>
                    {filled[s.key] ? <Check className="h-3.5 w-3.5" /> : i + 1}
                  </span>
                  {s.label}
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <main className="min-w-0 max-w-2xl">
          <h1 className="text-xl font-bold text-stone-900 md:text-2xl">{step === 0 ? `Welcome, ${profile.displayName.split(" ")[0]}!` : meta.title}</h1>
          <p className="mt-1 text-sm text-stone-500">{step === 0 ? "Let's set up your profile so clients can find and book you. It takes about 3 minutes, and you can skip anything." : meta.sub}</p>

          {filled[meta.key] && meta.key !== "live" && meta.key !== "you" && (
            <p className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
              <Check className="h-4 w-4 shrink-0" />Already filled in. Change anything you like, or press Next.
            </p>
          )}

          <div className="mt-6">
            {meta.key === "you" && <YouStep profile={profile} registerSave={registerSave} onSaved={loadProfile} />}
            {meta.key === "photos" && <PhotosStep registerSave={registerSave} showToast={showToast} onChanged={loadProfile} />}
            {meta.key === "about" && <AboutStep profile={profile} registerSave={registerSave} onSaved={loadProfile} />}
            {meta.key === "services" && <ServicesStep services={services} registerSave={registerSave} reload={loadServices} showToast={showToast} />}
            {meta.key === "live" && (
              <LiveStep profile={profile} hasServices={services.length > 0} registerSave={registerSave} showToast={showToast}
                jumpTo={(k) => goTo(STEPS.findIndex((s) => s.key === k))} />
            )}
          </div>

          {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

          {/* Phones: fixed to the bottom, in thumb reach. Larger screens: under the form. */}
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur md:static md:mt-8 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
            <div className="mx-auto flex max-w-2xl items-center gap-2">
              {step > 0 && (
                <Btn variant="ghost" onClick={() => goTo(step - 1)} aria-label="Back" className="px-3"><ArrowLeft className="h-4 w-4" /><span className="hidden sm:inline">Back</span></Btn>
              )}
              <button onClick={() => (step === LAST ? void finish() : goTo(step + 1))} className="ml-auto min-h-11 rounded-xl px-4 text-sm font-semibold text-stone-500 hover:bg-stone-100">
                Skip
              </button>
              <Btn onClick={next} disabled={busy} className="min-w-[8rem]">{busy ? "Saving…" : step === LAST ? "Go to dashboard" : "Next"}</Btn>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

type StepProps = { registerSave: (run: (() => Promise<string | null>) | null) => void };

/** Registers this step's save for the Next button; latest values are always used. */
function useStepSave(registerSave: StepProps["registerSave"], run: () => Promise<string | null>, deps: unknown[]) {
  useEffect(() => {
    registerSave(run);
    return () => registerSave(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

async function patchProfile(data: Record<string, unknown>): Promise<string | null> {
  const r = await api("/api/profile", "PATCH", data);
  return r.ok ? null : errMsg(r, "Could not save");
}

function YouStep({ profile, registerSave, onSaved }: StepProps & { profile: Profile; onSaved: () => Promise<unknown> }) {
  const [name, setName] = useState(profile.displayName);
  const { value, setValue, check, suggestions } = useUsernameCheck(profile.username, profile.username, { fullName: name });
  const changing = !!value && value !== profile.username;

  useStepSave(registerSave, async () => {
    const trimmed = name.trim();
    if (trimmed.length < 2) return "Enter your name (at least 2 letters).";
    if (changing && check.state !== "ok") return check.state === "checking" ? "Still checking that username. Try again in a moment." : "Pick an available username, or clear the field to keep yours.";
    if (trimmed !== profile.displayName) {
      const problem = await patchProfile({ displayName: trimmed });
      if (problem) return problem;
    }
    if (changing) {
      const r = await api("/api/auth/username", "POST", { username: value });
      if (!r.ok) return errMsg(r, "Could not change your username");
    }
    await onSaved();
    return null;
  }, [name, value, changing, check, profile.displayName]);

  const host = publicOrigin().replace(/^https?:\/\//, "");
  const shown = value || profile.username;
  return (
    <Card className="space-y-5 p-4 sm:p-5">
      <Input label="Your name or studio name *" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={100} />
      <div className="space-y-1">
        <label htmlFor="welcome-username" className={labelCls}>Username</label>
        <span className="relative block">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-500">@</span>
          <input id="welcome-username" value={value} onChange={(e) => setValue(e.target.value)} placeholder="your-name"
            autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" maxLength={24}
            aria-invalid={check.state === "bad"} aria-describedby="welcome-username-status" className={`${fieldCls} pl-8`} />
        </span>
        <p id="welcome-username-status" aria-live="polite" className="min-h-5 text-xs">
          {check.state === "idle" && <span className="text-stone-500">{value === profile.username ? "This is your current username. Type a new one to change it." : `Leave it empty to keep @${profile.username}.`} Letters, numbers, - and _.</span>}
          {check.state === "checking" && <span className="text-stone-500">Checking…</span>}
          {check.state === "ok" && <span className="inline-flex items-center gap-1 font-semibold text-emerald-700"><Check className="h-3.5 w-3.5" aria-hidden />@{value} is available</span>}
          {check.state === "bad" && <span className="text-red-600">{check.reason}</span>}
        </p>
        {suggestions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] font-medium text-stone-500">Try available:</span>
            {suggestions.map((s) => (
              <button key={s} type="button" onClick={() => setValue(s)}
                className="rounded-full border border-[#c8963e]/40 bg-[#fdf8f3] px-2.5 py-1 text-xs font-semibold text-[#6b0f2b] hover:border-[#6b0f2b] hover:bg-[#6b0f2b]/10">
                @{s}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="rounded-xl bg-stone-50 px-3.5 py-3">
        <p className={labelCls}>Your booking link</p>
        <p className="mt-1 break-all text-sm font-medium text-stone-800">{host}/book/<span className="text-[#6b0f2b]">{shown}</span></p>
      </div>
    </Card>
  );
}

function PhotosStep({ registerSave, showToast, onChanged }: StepProps & { showToast: (m: string) => void; onChanged: () => Promise<unknown> }) {
  // Photos save as soon as they're added, so Next has nothing left to save.
  useStepSave(registerSave, async () => null, []);
  return <ProfilePhotos showToast={showToast} onChanged={() => void onChanged()} />;
}

function AboutStep({ profile, registerSave, onSaved }: StepProps & { profile: Profile; onSaved: () => Promise<unknown> }) {
  const [form, setForm] = useState({
    bio: profile.bio ?? "", experienceYears: String(profile.experienceYears ?? 0),
    city: profile.city ?? "", state: profile.state ?? "", serviceAreas: profile.serviceAreas ?? "",
  });
  const set = (k: keyof typeof form, v: string) => setForm((p) => ({ ...p, [k]: v }));

  useStepSave(registerSave, async () => {
    const years = Number(form.experienceYears || 0);
    if (!Number.isInteger(years) || years < 0 || years > 80) return "Years of experience should be a whole number.";
    const problem = await patchProfile({ ...form, experienceYears: years });
    if (problem) return problem;
    await onSaved();
    return null;
  }, [form]);

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <Textarea label="Bio" rows={4} value={form.bio} onChange={(e) => set("bio", e.target.value)} maxLength={3000}
        placeholder="e.g. Bridal and party makeup artist in Surat for 6 years. HD and airbrush makeup, hairstyling and draping." />
      <div className="grid gap-4 sm:grid-cols-[1fr_1fr_9rem]">
        <Input label="City" value={form.city} onChange={(e) => set("city", e.target.value)} autoComplete="address-level2" />
        <Input label="State" value={form.state} onChange={(e) => set("state", e.target.value)} autoComplete="address-level1" />
        <Input label="Experience (years)" type="number" inputMode="numeric" min={0} max={80} value={form.experienceYears} onChange={(e) => set("experienceYears", e.target.value)} />
      </div>
      <Input label="Areas you travel to" hint="Cities, separated by commas." value={form.serviceAreas} onChange={(e) => set("serviceAreas", e.target.value)} placeholder="e.g. Surat, Navsari, Vapi" />
    </Card>
  );
}

function ServicesStep({ services, registerSave, reload, showToast }: StepProps & { services: ServiceItem[]; reload: () => Promise<void>; showToast: (m: string) => void }) {
  const empty = { name: "", price: "", pricingUnit: PRICING_UNITS[0], category: "" };
  const [form, setForm] = useState(empty);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const groups = categoryNames(services);

  async function add(): Promise<string | null> {
    const name = form.name.trim();
    const price = Number(form.price);
    if (name.length < 2) return "Enter a service name.";
    if (form.price === "" || !Number.isInteger(price) || price < 0) return "Enter a price in rupees.";
    setAdding(true);
    const r = await api("/api/services", "POST", { name, price, pricingUnit: form.pricingUnit, category: form.category.trim() || null, isCustom: true });
    setAdding(false);
    if (!r.ok) return errMsg(r, "Could not add service");
    setForm((p) => ({ ...empty, category: p.category }));
    await reload();
    return null;
  }

  async function onAdd(e: React.FormEvent) {
    e.preventDefault();
    setError((await add()) ?? "");
  }

  async function remove(s: ServiceItem) {
    const r = await api(`/api/services?id=${encodeURIComponent(s.id)}`, "DELETE");
    if (!r.ok) { showToast(errMsg(r, "Could not remove")); return; }
    await reload();
  }

  // Next also adds what's typed in the form, so nothing typed is lost.
  useStepSave(registerSave, async () => (form.name.trim() || form.price ? add() : null), [form]);

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5">
        <form onSubmit={onAdd} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
            <Input label="Service *" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} placeholder="e.g. HD Bridal Makeup" maxLength={150} />
            <Input label="Price (₹) *" type="number" inputMode="numeric" min={0} value={form.price} onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))} placeholder="0" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Charged" value={form.pricingUnit} onChange={(e) => setForm((p) => ({ ...p, pricingUnit: e.target.value }))}>
              {PRICING_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
            </Select>
            <Input label="Group" list="welcome-groups" value={form.category} onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
              placeholder="e.g. Bridal" hint="Optional. Groups keep your price list tidy." maxLength={60} />
            <datalist id="welcome-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
          </div>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <Btn type="submit" variant="ghost" disabled={adding} className="w-full sm:w-auto">{adding ? "Adding…" : "+ Add service"}</Btn>
        </form>
      </Card>

      {services.length > 0 && (
        <section aria-label="Your services">
          <p className={labelCls}>Added ({services.length})</p>
          <ul className="mt-2 divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200 bg-white">
            {services.map((s) => (
              <li key={s.id} className="flex items-center gap-3 px-3.5 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-stone-900">{s.name}</p>
                  <p className="text-xs text-stone-500">{fmtMoney(s.price)} {s.pricingUnit}{s.category ? ` · ${s.category}` : ""}</p>
                </div>
                <button onClick={() => void remove(s)} aria-label={`Remove ${s.name}`} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-stone-500 hover:bg-red-50 hover:text-red-500">
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function LiveStep({ profile, hasServices, registerSave, showToast, jumpTo }: StepProps & {
  profile: Profile; hasServices: boolean; showToast: (m: string) => void; jumpTo: (k: "photos" | "services") => void;
}) {
  const hasPhoto = !!profile.profileImage;
  const ready = hasPhoto && hasServices;
  const [isPublished, setPublished] = useState(profile.isPublished && ready);
  const [showPhonePublic, setShowPhone] = useState(profile.showPhonePublic);

  useStepSave(registerSave, () => patchProfile({ isPublished: isPublished && ready, showPhonePublic }), [isPublished, showPhonePublic, ready]);

  const url = bookingFormLink(profile.username);
  const shareText = bookingShareText(profile.displayName, url);
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-br from-[#6b0f2b] to-[#4a081c] p-4 text-white sm:p-5">
        <p className="text-xs text-amber-100/80">Your booking form link</p>
        <p className="mt-1 break-all text-sm font-semibold">{url}</p>
        <p className="mt-1 text-xs text-amber-100/80">Send it to clients. They fill in their dates, venue and services, and the booking comes to you.</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer"
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-500 text-sm font-semibold hover:bg-emerald-600">
            <MessageCircle className="h-4 w-4" />WhatsApp
          </a>
          <button onClick={() => { void navigator.clipboard.writeText(url).then(() => showToast("Link copied")); }}
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white/15 text-sm font-semibold hover:bg-white/25">
            <Copy className="h-4 w-4" />Copy link
          </button>
        </div>
      </div>

      <Card className="space-y-3 p-4 sm:p-5">
        <Switch checked={isPublished && ready} onChange={setPublished} disabled={!ready}
          label="Show me in the public marketplace" description="People searching for artists can find your profile." />
        {!ready && (
          <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            Add {!hasPhoto && !hasServices ? "a photo and a service" : !hasPhoto ? "a photo" : "a service"} first, so clients see a complete profile.{" "}
            {!hasPhoto && <button onClick={() => jumpTo("photos")} className="font-semibold underline">Add photo</button>}
            {!hasPhoto && !hasServices && " · "}
            {!hasServices && <button onClick={() => jumpTo("services")} className="font-semibold underline">Add service</button>}
          </p>
        )}
        <div className="border-t border-stone-100 pt-3">
          <Switch checked={showPhonePublic} onChange={setShowPhone} label="Show my phone number publicly" description="Clients see your number on your profile." />
        </div>
      </Card>
    </div>
  );
}
