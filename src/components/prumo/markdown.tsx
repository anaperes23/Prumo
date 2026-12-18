// Markdown simples das respostas da Julia e do Nick: títulos (###), listas (- e 1.) e **negrito**.
import type { ReactElement } from "react";

function Inline({ text }: Readonly<{ text: string }>): ReactElement {
  const parts = text.split(/(\*\*[^*]+\*\*)/u);
  return (
    <>
      {parts.map((part, index) =>
        part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
          <strong key={index} className="font-semibold text-white">
            {part.slice(2, -2)}
          </strong>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}

export function AgentMarkdown({ text }: Readonly<{ text: string }>): ReactElement {
  const lines = text.replaceAll("\r", "").split("\n");
  return (
    <div className="flex flex-col gap-1.5">
      {lines.map((raw, index) => {
        const line = raw.trimEnd();
        if (line.trim() === "") {
          return <div key={index} className="h-0.5" />;
        }
        const title = /^#{1,4}\s+(.*)$/u.exec(line);
        if (title !== null) {
          return (
            <p key={index} className="text-[15px] font-semibold">
              <Inline text={(title[1] ?? "").replaceAll("**", "")} />
            </p>
          );
        }
        const item = /^\s*[-*•]\s+(.*)$/u.exec(line);
        if (item !== null) {
          return (
            <p key={index} className="flex gap-2 pl-0.5">
              <span className="text-lima">•</span>
              <span className="flex-1">
                <Inline text={item[1] ?? ""} />
              </span>
            </p>
          );
        }
        const numbered = /^\s*(\d+)[.)]\s+(.*)$/u.exec(line);
        if (numbered !== null) {
          return (
            <p key={index} className="flex gap-2 pl-0.5">
              <span className="font-semibold text-lima">{numbered[1]}.</span>
              <span className="flex-1">
                <Inline text={numbered[2] ?? ""} />
              </span>
            </p>
          );
        }
        return (
          <p key={index}>
            <Inline text={line} />
          </p>
        );
      })}
    </div>
  );
}
