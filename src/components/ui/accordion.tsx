import type { ReactNode } from "react";

type AccordionItem = {
  key: string;
  title: string;
  content: ReactNode;
};

type AccordionProps = {
  items: AccordionItem[];
};

export function Accordion({ items }: AccordionProps) {
  return (
    <div className="grid gap-2">
      {items.map((item) => (
        <details key={item.key} className="rounded-xl border border-border bg-card p-3">
          <summary className="cursor-pointer font-medium">{item.title}</summary>
          <div className="pt-2 text-sm text-muted-foreground">{item.content}</div>
        </details>
      ))}
    </div>
  );
}
