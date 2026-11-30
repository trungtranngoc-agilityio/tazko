"""The allow-list a card description is cleaned with before it is stored."""

from __future__ import annotations

import re

import pytest

from tazko.modules.cards.rich_text import clean

HOSTILE = [
    "<script>alert(1)</script>",
    "<SCRIPT SRC=https://evil.example/x.js></SCRIPT>",
    "<img src=x onerror=alert(1)>",
    "<p onclick='alert(1)'>hi</p>",
    "<b onmouseover=alert(1)>hi</b>",
    '<a href="javascript:alert(1)">x</a>',
    '<a href="  JaVaScRiPt:alert(1)">x</a>',
    '<a href="data:text/html,<script>alert(1)</script>">x</a>',
    "<svg onload=alert(1)><circle/></svg>",
    "<math><mi xlink:href='javascript:alert(1)'>x</mi></math>",
    "<iframe src=https://evil.example></iframe>",
    "<object data=https://evil.example></object>",
    "<style>body{display:none}</style>",
    "<p style='background:url(https://evil.example/t.png)'>hi</p>",
    "<form action=https://evil.example><button>go</button></form>",
    "<details open ontoggle=alert(1)>x</details>",
    "<div><scr<script>ipt>alert(1)</scr</script>ipt></div>",
    "<!--<script>alert(1)</script>-->",
    "<p>a</p><base href=https://evil.example>",
    "<meta http-equiv=refresh content='0;url=https://evil.example'>",
]


@pytest.mark.parametrize("html", HOSTILE)
def test_scripts_event_attributes_and_unsafe_addresses_never_survive(html: str) -> None:
    cleaned = clean(html).lower()

    assert "<script" not in cleaned
    assert re.search(r"\son[a-z]+\s*=", cleaned) is None
    assert "javascript:" not in cleaned
    assert "data:" not in cleaned
    for tag in ("<img", "<svg", "<math", "<iframe", "<object", "<style", "<form", "<base", "<meta"):
        assert tag not in cleaned
    assert "style=" not in cleaned


def test_formatting_from_the_editor_is_kept() -> None:
    html = (
        "<h2>Plan</h2><h3>Steps</h3><p><b>bold</b> <strong>strong</strong> <i>it</i> <em>em</em>"
        " <u>under</u> <s>gone</s> <strike>old</strike> <code>x = 1</code><br></p>"
        "<blockquote>said</blockquote><ul><li>one</li></ul><ol><li>two</li></ol>"
        "<pre>block</pre><div><span>line</span></div>"
    )

    assert clean(html) == html


def test_a_link_keeps_only_its_web_address_and_opens_in_a_new_tab() -> None:
    cleaned = clean('<a href="https://example.com/a?b=1" title="t" id="i" class="c">site</a>')

    assert cleaned == (
        '<a href="https://example.com/a?b=1" target="_blank" rel="noopener noreferrer">site</a>'
    )


@pytest.mark.parametrize("href", ["/local", "mailto:a@example.com", "ftp://example.com", "#top"])
def test_a_link_to_anything_but_a_web_address_loses_its_address(href: str) -> None:
    assert "href" not in clean(f'<a href="{href}">x</a>')


def test_a_tag_outside_the_list_keeps_its_text() -> None:
    assert clean("<h1>Title</h1><table><tr><td>cell</td></tr></table>") == "Titlecell"


def test_text_that_looks_like_markup_stays_text() -> None:
    assert (
        clean("1 &lt; 2 &amp;&amp; <p>a &lt;b&gt;</p>") == "1 &lt; 2 &amp;&amp; <p>a &lt;b&gt;</p>"
    )
