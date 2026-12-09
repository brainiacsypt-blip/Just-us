export default async function handler(req, res) {
    const categories = {
        trending: "/trending/all/week",
        movies: "/movie/popular",
        series: "/tv/popular",
        hollywood: "/discover/movie?with_original_language=en",
        bollywood: "/discover/movie?with_original_language=hi",
        tollywood: "/discover/movie?with_original_language=te",
        anime: "/discover/tv?with_genres=16&with_original_language=ja",
        animeMovies: "/discover/movie?with_genres=16&with_original_language=ja",
        kdrama: "/discover/tv?with_original_language=ko",
        romance: "/discover/movie?with_genres=10749",
        horror: "/discover/movie?with_genres=27",
        comedy: "/discover/movie?with_genres=35",
        action: "/discover/movie?with_genres=28",
        thriller: "/discover/movie?with_genres=53",
        upcoming: "/movie/upcoming",
        topRated: "/movie/top_rated"
    };

    const { category = "trending", query, page = 1 } = req.query;

    const endpoint = query
        ? "/search/multi"
        : categories[category];

    if (!endpoint) {
        return res.status(400).json({
            error: "Invalid category"
        });
    }

    try {
        const url = new URL(
            `https://api.themoviedb.org/3${endpoint}`
        );

        url.searchParams.set("api_key", process.env.TMDB_API_KEY);
        url.searchParams.set("language", "en-US");
        url.searchParams.set("page", String(page));
        url.searchParams.set("include_adult", "false");

        if (query) {
            url.searchParams.set("query", query);
        }

        const response = await fetch(url);

        if (!response.ok) {
            return res.status(response.status).json({
                error: "TMDB request failed"
            });
        }

        const data = await response.json();

        data.results = (data.results || []).filter(
            item => item.media_type !== "person" && !item.adult
        );

        res.setHeader(
            "Cache-Control",
            "s-maxage=3600, stale-while-revalidate=86400"
        );

        return res.status(200).json(data);

    } catch (error) {
        return res.status(500).json({
            error: "Unable to fetch entertainment data"
        });
    }
}
