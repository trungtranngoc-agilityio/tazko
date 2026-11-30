"""The allow-list a card description is cleaned with before it is stored, so
whatever one person sends, everyone else's browser only ever gets formatting
and web links. Parsing is left to nh3, a maintained HTML sanitizer."""

from __future__ import annotations

import nh3

# What the description editor makes: paragraphs and line breaks, bold, italic,
# underline, strikethrough, two heading levels, quotes, lists, code and links.
TAGS = {
    "p", "br", "div", "span", "b", "strong", "i", "em", "u", "s", "strike",
    "h2", "h3", "blockquote", "ul", "ol", "li", "code", "pre", "a",
}  # fmt: skip


def clean(html: str) -> str:
    """Keep only the tags above, no attribute but a link's http or https
    address, and make every link open in a new tab without access back to the board."""
    return nh3.clean(
        html,
        tags=TAGS,
        clean_content_tags={"script", "style"},
        attributes={"*": set(), "a": {"href"}},
        url_schemes={"http", "https"},
        url_relative="deny",
        link_rel="noopener noreferrer",
        set_tag_attribute_values={"a": {"target": "_blank"}},
        strip_comments=True,
    )
