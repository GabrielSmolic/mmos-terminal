// ---------------------------------------------------------------------------
// about.js — sve o autoru na jednom mjestu. OVO JE DATOTEKA ZA UREĐIVANJE.
//
// - Tekst piši između navodnika. Ako u tekstu treba navodnik ", napiši \".
// - Redak se briše tako da se obriše cijeli [ ... ], zajedno sa zarezom.
// ---------------------------------------------------------------------------

// Prvi redak koji ispiše `whoami`.
export const INTRO = "the guest. But you probably meant the guy who made this:";

// Podaci: ["naziv", "vrijednost"]
export const FACTS = [
  ["Name", "Gabriel Smolic"],
  ["Studying", " Faculty of Informatics and digital tehnologies (FIDIT) , Rijeka"],
  ["Interests", "homelab (kind of), videogames, tv shows/movies, music"],
  ["Known problems", "Starting a seminar too late"],
];

// Poveznice: ["naziv", "adresa"]. Adresa mora početi s https://
export const LINKS = [
  ["GitHub", "https://github.com/GabrielSmolic"],
  ["Docker Hub", "https://hub.docker.com/u/gabrielsmolic"],
];

// Sadržaj datoteke ~/about_me.txt (čita se s `dog about_me.txt`).
export const ABOUT_ME = [
  "About me",
  "========",
  "",
  "Ever since my dad showed me how to work on the computer when I was little, I always wanted to work in the field of programming. I struggle to get things I love done and that's the reason I still struggle to code even though I knew the basics I need to start since the Elementary school.",
  "I didn't have any other ideas that could be usefull or fun so I started working on personal page in the style of linux bash, but just as I started working on it, I came up for an idea to make the linux bash parody with little easter eggs. If I started working on this earlier I would have done much more, but I think this is enough",
];
