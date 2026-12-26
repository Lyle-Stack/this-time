import type {ReactNode} from "react";

import {Description, FieldError, Input, Label, ListBox, NumberField, Select, Switch, TextArea, TextField} from "@heroui/react";
import {useId} from "react";

/** Cuts between whole characters, as an emoji of a family is several letters long, and leaves no half word */
export function cut(text: string, max: number) {
  const all = text.trim();
  let short = "";
  for (const {segment} of new Intl.Segmenter("zh-Hant").segment(all)) {
    if (short.length + segment.length > max) break;
    short += segment;
  }

  return short === all ? all : short.replace(/\s+(\p{Script=Latin}+)?$/u, "");
}

interface TextProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  max: number;
  isOptional?: boolean;
  /** What is wrong, in a form that checks itself; other forms say what is missing when they are sent */
  error?: string;
  placeholder?: string;
  hint?: string;
  rows?: number;
  /** One line that becomes two when the text is long */
  grows?: boolean;
  isNumber?: boolean;
  isLabelHidden?: boolean;
}
export function Text({label, value, onChange, max, isOptional, error, placeholder, hint, rows, grows, isNumber, isLabelHidden}: TextProps) {
  const change = (v: string) => onChange(isNumber ? v.replace(/\D/g, "") : grows ? v.replace(/\n/g, "") : v);

  return (
    <TextField fullWidth autoComplete="off" inputMode={isNumber ? "numeric" : undefined} isInvalid={error ? true : undefined} isRequired={!isOptional} maxLength={max} validate={(v) => (isOptional || v.trim() ? null : "這一欄要填")} value={value} onChange={change}>
      <Label className={isLabelHidden ? "sr-only" : undefined}>{label}</Label>
      {grows ? <TextArea className="field-sizing-content min-h-0 resize-none" placeholder={placeholder} rows={1} /> : rows ? <TextArea placeholder={placeholder} rows={rows} /> : <Input placeholder={placeholder} />}
      {hint && !error && <Description>{hint}</Description>}
      <FieldError>{error ?? "這一欄要填"}</FieldError>
    </TextField>
  );
}

/** What others in this group see; the LINE name stays as it is */
export const NameField = (field: {value: string; onChange: (v: string) => void}) => <Text hint="只用在這個團體，最多 20 個字，之後可以改" label="怎麼稱呼你？" max={20} {...field} />;

/** One part of a long form */
export const Section = ({title, note, aside, children}: {title: string; note?: string; aside?: ReactNode; children?: ReactNode}) => (
  <section className="flex flex-col gap-4 rounded-[28px] bg-surface p-4.5 pb-6 shadow-(--pouf-row)">
    <div className="flex min-h-8 items-center justify-between gap-3">
      <h2 className="min-w-0 text-[17px] font-black">{title}{note && <span className="ml-2 text-[13.5px] font-[500] text-muted">{note}</span>}</h2>
      {aside}
    </div>
    {children}
  </section>
);

export const Wrong = ({children, id}: {children: ReactNode; id?: string}) => <p id={id} className="mt-1.5 text-[13px] font-bold text-(--pouf-danger-text)" role="alert">{children}</p>;

/** The question on the left, minus and plus on the right. `data-error` is where a form scrolls to. */
export function Count({label, hint, value, onChange, min = 0, max = 999, isRequired, empty, error}: {label: string; hint?: string; value: number | null; onChange: (v: number | null) => void; min?: number; max?: number; isRequired?: boolean; empty?: string; error?: string}) {
  return (
    <NumberField data-error={error ? "" : undefined} isInvalid={!!error} maxValue={max} minValue={min} value={value ?? NaN} onChange={(v) => onChange(Number.isNaN(v) ? null : v)}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0"><Label className="block text-[15px] leading-snug font-black">{label}{isRequired && " *"}</Label>{hint && <Description className="mt-0.5 block text-[13px] leading-[18px] font-[500]">{hint}</Description>}</div>
        <NumberField.Group className="w-[136px] shrink-0"><NumberField.DecrementButton /><NumberField.Input className="w-full min-w-0 px-0 text-center" placeholder={empty} /><NumberField.IncrementButton /></NumberField.Group>
      </div>
      <FieldError>{error}</FieldError>
    </NumberField>
  );
}

/** The switch stands on the right edge, under the other controls; inline keeps it next to its words */
export const Toggle = ({children, isOn, onChange, inline}: {inline?: boolean; children: ReactNode; isOn: boolean; onChange: (on: boolean) => void}) => (
  <Switch className={inline ? "shrink-0" : "w-full"} isSelected={isOn} onChange={onChange}>
    <Switch.Content className={inline ? "gap-2.5 text-[14px]" : "w-full justify-between gap-3 text-[15px] font-black"}><span>{children}</span><Switch.Control><Switch.Thumb /></Switch.Control></Switch.Content>
  </Switch>
);

const HOURS = Array.from({length: 24}, (_, i) => String(i).padStart(2, "0"));
const MINUTES = Array.from({length: 12}, (_, i) => String(i * 5).padStart(2, "0"));

/** Hour and minute, "" until chosen, from two short lists; typing a time on a phone goes wrong too easily */
export function Time({label, note, isRequired, value: [h, m], onChange, error}: {label: string; note?: string; isRequired?: boolean; value: [string, string]; onChange: (v: [string, string]) => void; error?: string}) {
  const id = useId();
  const pick = (what: string, options: string[], value: string, set: (v: string) => void) => (
    <Select fullWidth aria-label={`${label}的${what}`} isInvalid={!!error} placeholder={what} value={value || null} onChange={(v) => set(String(v ?? ""))}>
      <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
      <Select.Popover><ListBox className="max-h-64 overflow-y-auto">{options.map((o) => <ListBox.Item key={o} id={o} textValue={o}>{o} {what}<ListBox.ItemIndicator /></ListBox.Item>)}</ListBox></Select.Popover>
    </Select>
  );

  return (
    <div aria-describedby={error && id} aria-label={label} data-error={error ? "" : undefined} role="group">
      <div className="flex items-center gap-2.5">
        <span className="w-14 shrink-0 text-[15px] leading-tight font-black">{label}{isRequired && " *"}{note && <span className="block text-[12.5px] font-[500] text-muted">{note}</span>}</span>
        {pick("時", HOURS, h, (v) => onChange([v, m]))}
        {pick("分", MINUTES, m, (v) => onChange([h, v]))}
      </div>
      {error && <Wrong id={id}>{error}</Wrong>}
    </div>
  );
}
