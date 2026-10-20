const API_URL = "https://commons.wikimedia.org/w/api.php";

export async function searchWikimediaImages(query) {
  const searchTerm = query.trim();
  if (!searchTerm) return [];

  const params = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: `${searchTerm} filetype:bitmap`,
    gsrlimit: "8",
    gsrnamespace: "6",
    prop: "imageinfo",
    iiprop: "url|extmetadata",
    iiurlwidth: "800",
    format: "json",
    origin: "*",
  });

  const response = await fetch(`${API_URL}?${params.toString()}`);
  if (!response.ok) {
    throw new Error(`Wikimedia Commons request failed with status ${response.status}.`);
  }

  const data = await response.json();
  return Object.values(data.query?.pages || {})
    .map((page) => {
      const imageInfo = page.imageinfo?.[0];
      return {
        title: page.title?.replace(/^File:/, "") || "Untitled image",
        imageUrl: imageInfo?.thumburl || imageInfo?.url || "",
        sourceUrl: imageInfo?.descriptionurl || "",
      };
    })
    .filter((image) => image.imageUrl);
}
