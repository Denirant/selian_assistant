import { Fragment, type ElementType, type ReactNode } from "react";
import { marked } from "marked";

type MarkdownToken = Record<string, any>;

function safeHref(value = "") {
  return /^(https?:|mailto:|tel:|\/|#)/i.test(value) ? value : "#";
}

function inline(tokens: MarkdownToken[] = []): ReactNode {
  return tokens.map((token, index) => {
    const key = `${token.type}-${index}`;
    switch (token.type) {
      case "strong":
        return (
          <strong className="font-semibold text-slate-950" key={key}>
            {inline(token.tokens)}
          </strong>
        );
      case "em":
        return <em key={key}>{inline(token.tokens)}</em>;
      case "del":
        return <del key={key}>{inline(token.tokens)}</del>;
      case "codespan":
        return (
          <code
            className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[0.9em] text-slate-800"
            key={key}
          >
            {token.text}
          </code>
        );
      case "br":
        return <br key={key} />;
      case "link": {
        const href = safeHref(token.href);
        const external = /^https?:/i.test(href);
        return (
          <a
            className="font-medium text-blue-600 underline decoration-blue-200 underline-offset-2 hover:text-blue-700"
            href={href}
            key={key}
            rel={external ? "noreferrer noopener" : undefined}
            target={external ? "_blank" : undefined}
          >
            {inline(token.tokens)}
          </a>
        );
      }
      case "image":
        return token.text || "Изображение";
      case "escape":
      case "text":
        return token.tokens?.length ? inline(token.tokens) : token.text;
      case "html":
        return token.text;
      default:
        return token.tokens?.length ? inline(token.tokens) : token.text || token.raw;
    }
  });
}

function blocks(tokens: MarkdownToken[] = [], prefix = "block"): ReactNode {
  return tokens.map((token, index) => {
    const key = `${prefix}-${token.type}-${index}`;
    switch (token.type) {
      case "space":
        return null;
      case "heading": {
        const Tag = `h${Math.min(token.depth, 4)}` as ElementType;
        return (
          <Tag
            className="mt-2 text-sm font-semibold leading-5 text-slate-950 first:mt-0"
            key={key}
          >
            {inline(token.tokens)}
          </Tag>
        );
      }
      case "paragraph":
        return (
          <p className="leading-6 first:mt-0" key={key}>
            {inline(token.tokens)}
          </p>
        );
      case "text":
        return (
          <Fragment key={key}>
            {token.tokens?.length ? inline(token.tokens) : token.text}
          </Fragment>
        );
      case "list": {
        return (
          <div className="space-y-1.5 leading-5" key={key}>
            {(token.items || []).map((item: MarkdownToken, itemIndex: number) => (
              <div key={`${key}-item-${itemIndex}`}>
                {blocks(item.tokens, `${key}-${itemIndex}`)}
              </div>
            ))}
          </div>
        );
      }
      case "table":
        return (
          <p className="leading-6" key={key}>
            {(token.rows || []).map((row: MarkdownToken[], rowIndex: number) => (
              <Fragment key={`${key}-row-${rowIndex}`}>
                {row.map((cell, cellIndex) => (
                  <Fragment key={`${key}-cell-${rowIndex}-${cellIndex}`}>
                    {cellIndex > 0 ? " — " : null}
                    {cellIndex === 0 ? (
                      <strong className="font-medium text-slate-900">
                        {inline(cell.tokens)}
                      </strong>
                    ) : (
                      inline(cell.tokens)
                    )}
                  </Fragment>
                ))}
                {rowIndex < token.rows.length - 1 ? ". " : "."}
              </Fragment>
            ))}
          </p>
        );
      case "blockquote":
        return (
          <blockquote
            className="border-l-2 border-blue-300 pl-3 text-slate-600"
            key={key}
          >
            {blocks(token.tokens, key)}
          </blockquote>
        );
      case "code":
        return (
          <pre
            className="max-w-full overflow-x-auto rounded-xl bg-slate-900 p-3 font-mono text-[10px] leading-4 text-slate-100"
            key={key}
          >
            <code>{token.text}</code>
          </pre>
        );
      case "hr":
        return <hr className="border-slate-200" key={key} />;
      case "html":
        return (
          <p className="leading-6" key={key}>
            {token.text}
          </p>
        );
      default:
        return token.tokens?.length ? (
          <Fragment key={key}>{blocks(token.tokens, key)}</Fragment>
        ) : (
          <Fragment key={key}>{token.text || token.raw}</Fragment>
        );
    }
  });
}

export default function MarkdownMessage({ content }: { content: string }) {
  const tokens = marked.lexer(content, { gfm: true, breaks: true }) as MarkdownToken[];
  return <div className="space-y-2 break-words">{blocks(tokens)}</div>;
}
