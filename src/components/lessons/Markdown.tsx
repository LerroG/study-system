import { Component, memo } from "react";
import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { markdownMaxLength, safeWebUrl } from "../../schemas/lessonMaterialSchemas";
import "katex/dist/katex.min.css";

interface MarkdownNode {
  type: string;
  value?: string;
  lang?: string;
  children?: MarkdownNode[];
  position?: { start: { offset?: number } };
  data?: { hProperties?: { className?: string[] } };
}

function limitMath() {
  return (tree: MarkdownNode, file: { value: string | Uint8Array }) => {
    const source = String(file.value);
    let formulas = 0;
    const stack = [tree];
    while (stack.length) {
      const node = stack.pop();
      if (!node) break;
      if (node.children) {
        for (let index = node.children.length - 1; index >= 0; index--) stack.push(node.children[index]);
      }
      if (node.lang === "math" && node.type === "code") node.lang = undefined;
      if (node.type !== "math" && node.type !== "inlineMath") continue;
      const value = node.value ?? "";
      const display = node.type === "math" || source.startsWith("$$", node.position?.start.offset);
      formulas++;
      if (value.length > 1000 || formulas > 80 || /\\(?:g?def|edef|xdef|let|futurelet|newcommand|renewcommand|providecommand|global|expandafter)(?![A-Za-z])/u.test(value)) {
        node.type = display && node.type === "math" ? "code" : "inlineCode";
        node.value = display ? `$$${value}$$` : `$${value}$`;
        node.data = undefined;
      } else if (display && node.type === "inlineMath" && node.data?.hProperties) {
        node.data.hProperties.className = ["language-math", "math-display"];
      }
    }
  };
}

class MarkdownFallback extends Component<{ source: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <pre>{this.props.source}</pre> : this.props.children;
  }
}

const Markdown = memo(function Markdown({ source }: { source: string }) {
  if (!source.trim()) return <p className="plan-muted">Материал пока пуст.</p>;
  const text = source.slice(0, markdownMaxLength);
  return (
    <div className="study-markdown">
      <MarkdownFallback key={text} source={text}>
        <ReactMarkdown skipHtml disallowedElements={["img"]} remarkPlugins={[remarkGfm, remarkMath, limitMath]}
          rehypePlugins={[[rehypeKatex, { trust: false, maxExpand: 100, maxSize: 8, strict: "ignore" }]]}
          urlTransform={(url, key) => key === "href" ? safeWebUrl(url) ?? (/^#[\w-]+$/u.test(url) ? url : "") : ""}
          components={{
            a: ({ href, children }) => href
              ? <a href={href} target={href.startsWith("#") ? undefined : "_blank"} rel="noopener noreferrer">{children}</a>
              : <span>{children}</span>,
            table: ({ children }) => <div className="markdown-scroll" tabIndex={0} role="region" aria-label="Таблица"><table>{children}</table></div>,
            pre: ({ children }) => <pre tabIndex={0}>{children}</pre>,
            span: ({ node: _node, className, children, ...props }) => (
              <span {...props} className={className} tabIndex={className === "katex-display" ? 0 : undefined}>{children}</span>
            ),
          }}>
          {text}
        </ReactMarkdown>
      </MarkdownFallback>
    </div>
  );
});

export default Markdown;
