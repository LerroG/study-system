import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Markdown from "./Markdown";

describe("Markdown rendering", () => {
  it("renders multilingual text, Markdown structure, inert code and both forms of math", () => {
    const html = renderToStaticMarkup(<Markdown source={[
      "# Теория 한글 中文 日本語", "", "- **Жирный** и *курсив*", "", "> Цитата", "",
      "| 名 | 값 |", "| --- | --- |", "| 中文 | 한글 |", "", "```js", "const value = '<input>'", "```", "",
      "В строке $x^2$.", "", "$$\n\\frac{1}{2}\n$$", "", "$$y^2$$",
    ].join("\n")} />);
    expect(html).toContain("<h1>Теория 한글 中文 日本語</h1>");
    for (const expected of ["<ul>", "<strong>", "<em>", "<blockquote>", "<table>", "<pre", "&lt;input&gt;"]) {
      expect(html).toContain(expected);
    }
    expect(html.match(/class="katex-display"/g)).toHaveLength(2);
    expect(html.match(/<math(?:\s|>)/g)).toHaveLength(3);
  });

  it("drops HTML and remote images, and turns unsafe links into text", () => {
    const html = renderToStaticMarkup(<Markdown source={[
      "<script>ignored</script>", "", "<iframe src=\"https://example.org/frame\"></iframe>", "",
      "![pixel](https://example.org/pixel.png)", "", "[unsafe](javascript&#58;alert%281%29)", "",
      "[bad](data:text/html,hello)", "", "[safe](https://example.org/path)", "", "$\\includegraphics{https://example.org/formula.png}$",
    ].join("\n")} />);
    expect(html).not.toMatch(/<(script|iframe|img)|href="(?:javascript|data):|src="https:/i);
    expect(html).toContain("<span>unsafe</span>");
    expect(html).toContain('href="https://example.org/path" target="_blank" rel="noopener noreferrer"');
  });

  it("renders source safely for oversized, expansion-heavy and invalid formulas", () => {
    const html = renderToStaticMarkup(<Markdown source={`$${"x".repeat(1001)}$\n\n$\\def{X}$\n\n$\\frac{$`} />);
    expect(html).toContain("<code>$");
    expect(html).toContain("katex-error");
  });
});
