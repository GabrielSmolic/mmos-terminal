# MMOS terminal

# Autor: Gabriel Smolić

Prvi seminarski rad iz kolegija *Mrežni i mobilni operacijski sustavi*,
Fakultet informatike i digitalnih tehnologija, Sveučilište u Rijeci.

Parodija Linux terminala. Izgleda kao najobičniji bash, ali ima svoje
svoja pravila, poput: `cat` ne postoji (postoji `dog`), za stvaranje datoteka treba reći
`please`, a `docker ps` prikazuje studije FIDIT-a.


Isprobaj odmah: https://mmos-terminal.netlify.app

Izvorni kod: https://github.com/GabrielSmolic/mmos-terminal

## Pokretanje

Potreban je samo Docker:

```sh
docker run -d --name mmos-terminal -p 8080:8080 gabrielsmolic/mmos-terminal:1.1.0
```

Zatim otvori http://localhost:8080.

Ako je port 8080 zauzet, promijeni prvi broj u neki drugi nezauzeti port

Zaustavljanje i brisanje kontejnera:

```sh
docker rm -f mmos-terminal
```

## Što isprobati

| Naredba | Što radi |
|---|---|
| `help` | popis naredbi |
| `woman <naredba>` | kao `man`, ali stvarno objasni |
| `ls -a`, `in <folder>`, `out` | kretanje po datotečnom sustavu |
| `dog readme.txt` | ispis datoteke |
| `please mkdir <ime>` | stvaranje foldera, ali morate pristojno pitati prije |
| `echo <tekst>` | ispis teksta... s jekom |
| `yes`, `no` | beskonačan ispis, prekida se s Ctrl+C |
| `sudo mmos install docker` | otključava naredbu `docker` |
| `docker ps` | studiji FIDIT-a kao kontejneri |
| `docker inspect diplomski` | predmeti odabranog studija |
| `sudo mmos update` | pokušaj updateanja terminala (koristite 3.put zaredom na vlastitu odgovornost)  |
| `tree` | drvo koje raste jednu minutu |
| `donut` | rotirajući 3D donut |
| `customize` | boje terminala |
| `sudo mmos install typewriter`, pa `typewriter <datoteka>` | uređivač teksta sa zvukom pisaće mašine |
| `rm -rf /*` | brisanje svega, uz potpis |
| `whoami` | tko je napravio terminal  (personal touch) |
| `whereami` | gdje se kontejner izvršava |
| `restart -all` | vraća sve na početno stanje |

Tab dopunjava naredbe, strelice ↑ i ↓ listaju povijest, a Ctrl+C prekida
naredbu.

## Postavke

| Varijabla | Vrijednosti | Značenje |
|---|---|---|
| `MMOS_LOCATION` | `local` (zadano), `azure` | što ispisuje naredba `whereami` |

```sh
docker run -d -p 8080:8080 -e MMOS_LOCATION=azure gabrielsmolic/mmos-terminal:1.1.0
```

Ista slika tako radi i lokalno i u cloudu, bez ponovne izgradnje.

## Izgradnja iz izvornog koda

```sh
git clone https://github.com/GabrielSmolic/mmos-terminal.git
cd mmos-terminal
docker build --build-arg APP_VERSION=1.1.0 -t mmos-terminal:1.1.0 .
docker run -d -p 8080:8080 mmos-terminal:1.1.0
```

`APP_VERSION` je verzija koju prikazuje `uname -a`.

## Kako je napravljeno

- **Aplikacija:** HTML, CSS i JavaScript bez frameworka i bez backenda.
  Naredbe se izvršavaju samo u pregledniku i ne diraju pravo računalo.
  Promjene u lažnom datotečnom sustavu čuvaju se u `localStorage`.
- **Slika:** `nginxinc/nginx-unprivileged` na Alpineu. nginx radi kao običan
  korisnik (UID 101), a ne kao root, i zato sluša na portu 8080.
- **Healthcheck:** Docker svakih 30 sekundi provjerava odgovara li stranica.

| Putanja | Sadržaj |
|---|---|
| `index.html`, `style.css` | stranica i izgled |
| `js/` | terminal, naredbe i lažni datotečni sustav |
| `js/about.js` | podaci o autoru za `whoami` |
| `data/fidit.json` | studiji i predmeti za `docker inspect` |
| `nginx/default.conf` | konfiguracija web servera |
| `docker/40-mmos-env.sh` | pri startu zapisuje lokaciju i verziju u `/env.json` |
| `netlify/_redirects` | proxy s lako pamtljive adrese na Azure |
| `docs/` | upute korak po korak |
| `Dockerfile` | izgradnja slike |

## Izvori

- `donut`: Andy Sloane, [Donut math](https://www.a1k0n.net/2011/07/20/donut-math.html)
- predmeti: [FIDIT](https://www.inf.uniri.hr)
