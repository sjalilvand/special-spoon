import bleach

LESSON_TAGS = (
    "p", "div", "br", "b", "strong", "i", "em", "u", "blockquote", "h2", "h3",
    "ul", "ol", "li", "a", "img", "table", "thead", "tbody", "tr", "th", "td",
)


def sanitize_lesson(html: str | None) -> str | None:
    if not html:
        return None
    return bleach.clean(
        html, tags=LESSON_TAGS,
        attributes={"a": ["href", "title"], "img": ["src", "alt"], "td": ["colspan", "rowspan"],
                    "th": ["colspan", "rowspan"]},
        protocols=["http", "https", "mailto"], strip=True,
    ).strip() or None
