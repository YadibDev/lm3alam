def safe_next(path: str | None) -> str:
    """Only a page of this website, never another site ("//evil.com")."""
    if not path or not path.startswith("/") or path.startswith("//"):
        return "/"
    # Browsers read "\\" as "/" and drop control characters: "/\\evil.com", "/\t/evil.com".
    if "\\" in path or any(ord(char) < 32 for char in path):
        return "/"
    return path
