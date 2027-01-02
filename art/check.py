#!/usr/bin/env python3
"""Checks that the website says the same as the README, docs/ and the example: commands, the report, the case, limits and numbers.
Usage: python3 art/check.py"""

import pathlib, re, sqlite3
from html.parser import HTMLParser

ROOT = pathlib.Path(__file__).resolve().parent.parent
VOID = {"meta", "link", "img", "source", "br", "input"}


class Page(HTMLParser):
    """Collects the text of every element, with the path of tags, ids and classes that leads to it."""

    def __init__(self, text):
        super().__init__()
        self.open, self.found = [], []
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        if tag not in VOID:
            a = dict(attrs)
            names = {tag, *(a.get("class") or "").split(), "#" + (a.get("id") or "")}
            self.open.append([names, []])

    def handle_endtag(self, tag):
        if tag not in VOID:
            names, text = self.open[-1]
            self.found.append(([n for n, _ in self.open], "".join(text)))
            self.open.pop()

    def handle_data(self, data):
        for _, text in self.open:
            text.append(data)

    def get(self, *path):
        """The text of every element whose last name is path[-1] and that stands inside the others, in this order."""

        def fits(names):
            rest = iter(names[:-1])
            return path[-1] in names[-1] and all(any(p in n for n in rest) for p in path[:-1])

        return [text for names, text in self.found if fits(names)]


def plain(markdown):
    return re.sub(r"`|\*\*|\[([^]]*)\]\([^)]*\)", lambda m: m[1] or "", markdown)


def points(text, start, stop):
    part = text.split(start, 1)[1].split(stop, 1)[0]
    return [plain(line[2:]) for line in part.split("\n") if line.startswith("- ")]


def main():
    readme, usage = (ROOT / "README.md").read_text(), (ROOT / "docs/usage.md").read_text()
    html = (ROOT / "site/index.html").read_text()
    page = Page(html)

    def same(what, got, want):
        assert want and got == want, f"{what}\n  page: {got!r}\n  docs: {want!r}"

    def code(*path):
        return [t.strip() for t in page.get(*path)]

    report = usage.split("prints this report.")[1].split("```\n")[1].rstrip("\n").split("\n")
    lines = page.get("#run", "ln")
    same("the report", lines[1:-2], report)
    same(
        "the two commands of the run",
        [lines[0], lines[-2]],
        ["$bugcut shop.db --migration rebuild_users.sql", "$sqlite3 new.db < case.sql"],
    )
    same("what the case prints", lines[-1], re.search(r"SQLite prints `(.+?)`", usage)[1])
    same(
        "the case",
        code("#case", "pre"),
        [usage.split("is for everybody else:")[1].split("```sql\n")[1].split("```")[0].strip()],
    )

    blocks = [b.strip() for b in re.findall(r"```(?:sh|python)\n(.*?)```", readme, re.S)]
    same("the install commands", code("#install", "pre"), blocks[:3])
    same("the quick start", code("#start", "pre"), blocks[3:6])
    for block in blocks[:3]:
        assert all(line.endswith("&&") for line in block.split("\n")[:-1]), "a wrong checksum doesn't stop the install"

    why = re.findall(r"\| \*\*(.+?)\*\* \| (.+?) \|", readme)
    same("what bugcut does", list(zip(page.get("#why", "dt"), page.get("#why", "dd"))), [(a, plain(b)) for a, b in why])
    same("your data", page.get("#data", "li")[:-4], points(readme, "## Your data", "> [!"))
    same("the limits", page.get("#limits", "li"), points(readme, "## Limits", "Read [all"))
    steps = re.findall(r"^\d\. \*\*(\w+)\.\*\* (.+)$", usage, re.M)
    same(
        "the names of the steps",
        [re.sub(r"\d", "", t).strip() for t in page.get("#how", "steps", "button")],
        [a for a, _ in steps],
    )
    same("the steps", page.get("#how", "steps", "p"), [b for _, b in steps])
    sentence = re.search(r"<b>(Turn a bug .+?)</b>", readme)[1]
    same("the sentence", page.get("hero", "words", "p"), [sentence])

    db = sqlite3.connect(":memory:")
    db.executescript((ROOT / "tests/fixtures/shop.sql").read_text())
    names = [n for (n,) in db.execute("SELECT name FROM sqlite_schema WHERE type = 'table'")]
    sizes = {n: f"{db.execute(f'SELECT count(*) FROM {n}').fetchone()[0]:,}" for n in names}
    same("the tables of the example", dict(zip(page.get("#how", "tb", "i"), page.get("#how", "tb", "em"))), sizes)
    total = sum(int(s.replace(",", "")) for s in sizes.values())
    assert f"{len(names)} tables and {total:,} rows became 2 tables and 2 rows" in " ".join(
        page.get("#case", "p")
    ), "the numbers of the example"
    version = re.search(r"^-- Made with bugcut ([\d.]+) ", code("#case", "pre")[0])[1]
    assert f"Install bugcut {version}" in page.get("#install", "h2") and f"Release {version}" in page.get(
        "footer", "a"
    ), "the version"
    assert not re.search(
        r'(?:src|srcset|href)="(?!#|[\w/.-]+"|https://github\.com/)', html
    ), "a link that leads somewhere new"
    print("The website says the same as the README and docs/.")


if __name__ == "__main__":
    main()
