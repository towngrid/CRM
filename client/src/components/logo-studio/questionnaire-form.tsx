// The logo questionnaire (spec A2) as a CRM screen: the same questions the public Logo Maker will ask,
// on one page in six sections. Used to start a job and to change its answers before round 1.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  LOGO_ADVENTURE, LOGO_CASE, LOGO_COLORS, LOGO_CUSTOMERS, LOGO_DETAIL, LOGO_FEEL_WORDS, LOGO_INDUSTRIES, LOGO_LETTERING,
  LOGO_SHAPES, LOGO_TYPES, LOGO_USES, YOU_PICK, type LogoQuestionnaire,
} from "@shared/logoQuestionnaire";

export type QuestionnaireDraft = Omit<LogoQuestionnaire, "competitors" | "references"> & {
  competitors: string[];
  references: { link: string; likes: "like" | "dislike"; note?: string }[];
};

export const EMPTY_QUESTIONNAIRE: QuestionnaireDraft = {
  businessName: "", industry: undefined, customers: [], logoType: YOU_PICK, tagline: undefined, keepIdea: undefined,
  feelWords: [], adventure: "balanced", colors: [], colorsAvoid: [], lettering: YOU_PICK, letterCase: YOU_PICK,
  shapes: YOU_PICK, detail: YOU_PICK, avoid: undefined, uses: [], competitors: ["", "", ""], references: [],
};

/** Ready to send: blank competitor boxes dropped. */
export function cleanQuestionnaire(q: QuestionnaireDraft): QuestionnaireDraft {
  return { ...q, competitors: q.competitors.map(c => c.trim()).filter(Boolean) };
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick}
      className={`rounded-full border px-3 py-1 text-sm transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted"}`}>
      {children}
    </button>
  );
}

function Question({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label className="text-sm font-medium">{n}. {title}</Label>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {children}
    </div>
  );
}

function OneOf<T extends string>({ value, options, onChange, youPick = true }: {
  value: T; options: readonly (readonly [string, string, ...string[]])[]; onChange: (v: T) => void; youPick?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(([k, name]) => <Chip key={k} on={value === k} onClick={() => onChange(k as T)}>{name}</Chip>)}
      {youPick && <Chip on={value === YOU_PICK} onClick={() => onChange(YOU_PICK as T)}>Not sure, you pick</Chip>}
    </div>
  );
}

function toggle<T>(list: T[], item: T, max?: number): T[] {
  if (list.includes(item)) return list.filter(x => x !== item);
  if (max && list.length >= max) return list;
  return [...list, item];
}

export function QuestionnaireForm({ initial, submitLabel, busy, onSubmit, extra }: {
  initial: QuestionnaireDraft; submitLabel: string; busy: boolean;
  onSubmit: (q: QuestionnaireDraft) => void; extra?: React.ReactNode;
}) {
  const [q, setQ] = useState<QuestionnaireDraft>({ ...initial, competitors: [...initial.competitors, "", "", ""].slice(0, 3) });
  const set = (patch: Partial<QuestionnaireDraft>) => setQ(prev => ({ ...prev, ...patch }));
  const industryIsOther = !!q.industry && !LOGO_INDUSTRIES.includes(q.industry);
  const [otherIndustry, setOtherIndustry] = useState(industryIsOther);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">1. About the business</CardTitle></CardHeader>
        <CardContent className="space-y-5">
          <Question n={1} title="Business name, exactly as it should appear">
            <Input value={q.businessName} maxLength={80} onChange={e => set({ businessName: e.target.value })} placeholder="Fernbrook Dog Grooming" />
          </Question>
          <Question n={2} title="Industry">
            <div className="flex flex-wrap items-center gap-2">
              <Select value={otherIndustry ? "__other" : q.industry ?? ""} onValueChange={v => {
                if (v === "__other") { setOtherIndustry(true); set({ industry: undefined }); } else { setOtherIndustry(false); set({ industry: v }); }
              }}>
                <SelectTrigger className="w-64"><SelectValue placeholder="Choose one" /></SelectTrigger>
                <SelectContent>
                  {LOGO_INDUSTRIES.map(i => <SelectItem key={i} value={i}>{i}</SelectItem>)}
                  <SelectItem value="__other">Other (type it)</SelectItem>
                </SelectContent>
              </Select>
              {otherIndustry && <Input className="w-64" maxLength={80} value={q.industry ?? ""} placeholder="e.g. Moving company" onChange={e => set({ industry: e.target.value || undefined })} />}
            </div>
          </Question>
          <Question n={3} title="Who your customers are" hint="Pick up to 2.">
            <div className="flex flex-wrap gap-2">
              {LOGO_CUSTOMERS.map(([k, name]) => <Chip key={k} on={q.customers.includes(k)} onClick={() => set({ customers: toggle(q.customers, k, 2) })}>{name}</Chip>)}
            </div>
          </Question>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">2. Concept and structure</CardTitle></CardHeader>
        <CardContent className="space-y-5">
          <Question n={4} title="Logo type">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {[...LOGO_TYPES, [YOU_PICK, "Not sure, you pick", "We'll choose what suits the business."] as const].map(([k, name, line]) => (
                <button key={k} type="button" onClick={() => set({ logoType: k })}
                  className={`rounded-md border p-3 text-left text-sm ${q.logoType === k ? "border-primary ring-2 ring-primary/30" : "hover:bg-muted"}`}>
                  <span className="font-medium">{name}</span><br /><span className="text-muted-foreground">{line}</span>
                </button>
              ))}
            </div>
          </Question>
          <Question n={5} title="Add a tagline?" hint="Leave empty for just the name. With a tagline, a version without it is made too, for small sizes.">
            <Input value={q.tagline ?? ""} maxLength={80} placeholder="e.g. Happy dogs, every visit" onChange={e => set({ tagline: e.target.value || undefined })} />
          </Question>
          <Question n={6} title="The one idea the logo should never lose (optional)" hint={'Examples: "a truck", "a paw", "the letter M", "speed", "trust".'}>
            <Input value={q.keepIdea ?? ""} maxLength={120} onChange={e => set({ keepIdea: e.target.value || undefined })} />
          </Question>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">3. Personality</CardTitle></CardHeader>
        <CardContent className="space-y-5">
          <Question n={7} title="Three words someone should feel in a two-second glance" hint={`Pick 3 (${q.feelWords.length} picked).`}>
            <div className="flex flex-wrap gap-2">
              {LOGO_FEEL_WORDS.map(w => <Chip key={w} on={q.feelWords.includes(w)} onClick={() => set({ feelWords: toggle(q.feelWords, w, 3) })}>{w}</Chip>)}
            </div>
          </Question>
          <Question n={8} title="How adventurous should we be?">
            <OneOf value={q.adventure} options={LOGO_ADVENTURE} onChange={v => set({ adventure: v })} />
          </Question>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">4. Visual guardrails</CardTitle></CardHeader>
        <CardContent className="space-y-5">
          <Question n={9} title="Colors" hint="Pick up to 3, or none for “you pick”. Then cross out any colors to avoid.">
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {LOGO_COLORS.map(([k, name, hex]) => (
                  <Chip key={k} on={q.colors.includes(k)} onClick={() => set({ colors: toggle(q.colors, k, 3), colorsAvoid: q.colorsAvoid.filter(c => c !== k) })}>
                    <span className="mr-1 inline-block h-3 w-3 rounded-full border align-middle" style={{ background: hex }} />{name}
                  </Chip>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">Colors to avoid:</p>
              <div className="flex flex-wrap gap-2">
                {LOGO_COLORS.map(([k, name, hex]) => (
                  <Chip key={k} on={q.colorsAvoid.includes(k)} onClick={() => set({ colorsAvoid: toggle(q.colorsAvoid, k), colors: q.colors.filter(c => c !== k) })}>
                    <span className="mr-1 inline-block h-3 w-3 rounded-full border align-middle" style={{ background: hex }} />
                    <span className={q.colorsAvoid.includes(k) ? "line-through" : ""}>{name}</span>
                  </Chip>
                ))}
              </div>
            </div>
          </Question>
          <Question n={10} title="Lettering style">
            <div className="space-y-2">
              <OneOf value={q.lettering} options={LOGO_LETTERING} onChange={v => set({ lettering: v })} />
              <OneOf value={q.letterCase} options={LOGO_CASE} onChange={v => set({ letterCase: v })} />
            </div>
          </Question>
          <Question n={11} title="Shapes">
            <div className="space-y-2">
              <OneOf value={q.shapes} options={LOGO_SHAPES} onChange={v => set({ shapes: v })} youPick={false} />
              <OneOf value={q.detail} options={LOGO_DETAIL} onChange={v => set({ detail: v })} />
            </div>
          </Question>
          <Question n={12} title="Things to avoid (optional)" hint={'e.g. "anything that looks like a cartoon", "no swooshes".'}>
            <Textarea rows={2} maxLength={300} value={q.avoid ?? ""} onChange={e => set({ avoid: e.target.value || undefined })} />
          </Question>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">5. Real-world use</CardTitle></CardHeader>
        <CardContent>
          <Question n={13} title="Where it'll be used" hint="Embroidery or vehicle push the designs toward fewer colors and bolder shapes.">
            <div className="flex flex-wrap gap-2">
              {LOGO_USES.map(([k, name]) => <Chip key={k} on={q.uses.includes(k)} onClick={() => set({ uses: toggle(q.uses, k) })}>{name}</Chip>)}
            </div>
          </Question>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">6. Optional extras</CardTitle>
          <CardDescription>Used only to avoid looking like others and to understand taste. Prompts never say “make it look like this”.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <Question n={14} title="Competitors (1–3 names or websites)">
            <div className="grid gap-2 sm:grid-cols-3">
              {q.competitors.map((c, i) => (
                <Input key={i} value={c} maxLength={120} onChange={e => set({ competitors: q.competitors.map((x, j) => (j === i ? e.target.value : x)) })} />
              ))}
            </div>
          </Question>
          <Question n={15} title="Logos they like or dislike (up to 3 links)" hint="Links only for now; picture uploads come once file storage is connected.">
            <div className="space-y-2">
              {q.references.map((r, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2">
                  <Input className="w-72" value={r.link} placeholder="https://…" onChange={e => set({ references: q.references.map((x, j) => (j === i ? { ...x, link: e.target.value } : x)) })} />
                  <OneOf value={r.likes} options={[["like", "Like"], ["dislike", "Dislike"]] as const} youPick={false}
                    onChange={v => set({ references: q.references.map((x, j) => (j === i ? { ...x, likes: v as "like" | "dislike" } : x)) })} />
                  <Input className="w-72" value={r.note ?? ""} maxLength={200} placeholder="What do they like or dislike about it?"
                    onChange={e => set({ references: q.references.map((x, j) => (j === i ? { ...x, note: e.target.value || undefined } : x)) })} />
                  <Button size="sm" variant="ghost" onClick={() => set({ references: q.references.filter((_, j) => j !== i) })}>Remove</Button>
                </div>
              ))}
              {q.references.length < 3 && (
                <Button size="sm" variant="outline" onClick={() => set({ references: [...q.references, { link: "", likes: "like" }] })}>Add a logo link</Button>
              )}
            </div>
          </Question>
        </CardContent>
      </Card>

      {extra}
      <Button onClick={() => onSubmit(cleanQuestionnaire(q))} disabled={busy || !q.businessName.trim()}>{submitLabel}</Button>
    </div>
  );
}
