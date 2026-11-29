import { BookOpenText, BriefcaseBusiness, Calculator, Code2 } from "lucide-react";

function categoryStyle(category: string) {
  if (/matematika|statistika|kalkulus/i.test(category)) return { className: "workspace-cover--math", Icon: Calculator };
  if (/bisnis|ekonomi|manajemen/i.test(category)) return { className: "workspace-cover--business", Icon: BriefcaseBusiness };
  if (/informatika|komputer|teknologi|programming/i.test(category)) return { className: "workspace-cover--computing", Icon: Code2 };
  return { className: "workspace-cover--default", Icon: BookOpenText };
}

export function WorkspaceCover({ category }: { category?: string | null }) {
  const label = category?.trim() || "Workspace";
  const { className, Icon } = categoryStyle(label);

  return (
    <div className={`workspace-cover ${className}`}>
      <span className="workspace-cover__label"><Icon aria-hidden="true" className="size-4" />{label}</span>
      <Icon aria-hidden="true" className="workspace-cover__watermark" />
    </div>
  );
}
