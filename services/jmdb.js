const API_KEY = "1d4f96b5d26491863d7d2e9b149fb801";
const BASE_URL = "https://api.themoviedb.org/3";
const IMAGE_URL = "https://image.tmdb.org/t/p/w500";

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
    thriller: "/discover/movie?with_genres=53"
};

async function fetchTMDB(endpoint, page = 1) {
    const url = new URL(BASE_URL + endpoint);

    url.searchParams.set("api_key", API_KEY);
    url.searchParams.set("language", "en-US");
    url.searchParams.set("include_adult", "false");
    url.searchParams.set("page", page);

    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(`TMDB Error: ${response.status}`);
    }

    const data = await response.json();

    return (data.results || [])
        .filter(item => item.media_type !== "person" && !item.adult)
        .map(formatMovie);
}

export async function getMovies(category = "trending", page = 1) {
    return fetchTMDB(categories[category] || categories.trending, page);
}

export async function searchMovies(query, page = 1) {
    return fetchTMDB(
        `/search/multi?query=${encodeURIComponent(query)}`,
        page
    );
}

function formatMovie(item) {
    const mediaType = item.media_type ||
        (item.first_air_date ? "tv" : "movie");

    return {
        id: `tmdb-${mediaType}-${item.id}`,
        title: item.title || item.name,
        description: item.overview,
        year: (item.release_date || item.first_air_date || "").slice(0, 4),
        rating: item.vote_average,
        mediaType,
        poster: item.poster_path
            ? IMAGE_URL + item.poster_path
            : null,
        backdrop: item.backdrop_path
            ? "https://image.tmdb.org/t/p/w1280" + item.backdrop_path
            : null
    };
}
