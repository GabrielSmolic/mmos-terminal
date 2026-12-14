# MMOS terminal: upute korak po korak

**Kolegij:** Mrežni i mobilni operacijski sustavi, 1. seminarski rad
**Autor:** Gabriel Smolic

| | |
|---|---|
| Web aplikacija | https://mmos-terminal.netlify.app |
| Slika na Docker Hubu | https://hub.docker.com/r/gabrielsmolic/mmos-terminal |
| Izvorni kod | https://github.com/GabrielSmolic/mmos-terminal |

Tko samo želi pokrenuti aplikaciju, dovoljan mu je korak 2 s objavljenom slikom:

```sh
docker run -d --name mmos-terminal -p 8080:8080 gabrielsmolic/mmos-terminal:1.1.0
```

## 0. Što je potrebno

- Git
- Docker s dodatkom buildx (`docker buildx version`)
- račun na Docker Hubu
- račun na Azureu (korišten je Azure for Students)
- račun na Netlifyju

U naredbama zamijeniti `gabrielsmolic` svojim korisničkim imenom na Docker Hubu.

## 1. Izgradnja slike

```sh
# preuzimanje izvornog koda
git clone https://github.com/GabrielSmolic/mmos-terminal.git
cd mmos-terminal

# APP_VERSION je verzija koju aplikacija prikazuje u naredbi "uname -a"
docker build --build-arg APP_VERSION=1.1.0 -t mmos-terminal:1.1.0 .
```

Dockerfile je komentiran naredbu po naredbu.

## 2. Lokalno pokretanje i provjera

```sh
# -d: u pozadini, -p 8080:8080: port računala na port kontejnera
docker run -d --name mmos-terminal -p 8080:8080 mmos-terminal:1.1.0

# nakon tridesetak sekundi STATUS treba biti "healthy"
docker ps
```

Otvoriti http://localhost:8080 i upisati `whereami`. Odgovor je „On your own computer, professor.”

![Lokalno pokrenuta aplikacija](slike/01-lokalno.png)

```sh
# zaustavljanje i brisanje kontejnera
docker rm -f mmos-terminal
```

## 3. Objava na Docker Hub

1. Na https://hub.docker.com napraviti **javni** repozitorij `mmos-terminal`.
2. U postavkama računa, pod *Personal access tokens*, napraviti token s pravima *Read & Write*.
3. Prijaviti se, izgraditi sliku i objaviti je:

```sh
# umjesto lozinke zalijepiti token
docker login -u gabrielsmolic

# builder koji može graditi za više arhitektura odjednom (samo prvi put)
docker buildx create --name mmos --driver docker-container

# izgradnja za amd64 i arm64 te objava s dva taga
docker buildx build --builder mmos \
  --platform linux/amd64,linux/arm64 \
  --build-arg APP_VERSION=1.1.0 \
  -t gabrielsmolic/mmos-terminal:1.1.0 \
  -t gabrielsmolic/mmos-terminal:latest \
  --push .

# provjera: ispis mora sadržavati linux/amd64 i linux/arm64
docker buildx imagetools inspect gabrielsmolic/mmos-terminal:1.1.0
```

4. Sadržaj datoteke `README.md` zalijepiti u opis repozitorija (*Repository overview*).

![Repozitorij na Docker Hubu](slike/02-docker-hub.png)

## 4. Deployment na Azure Container Apps

### 4.1. Okruženje (CLI)

U portalu https://portal.azure.com otvoriti Cloud Shell (ikona `>_`), odabrati **Bash** i upisati:

```sh
az extension add --name containerapp --upgrade

# grupa u kojoj je sve vezano uz seminar
az group create --name mmos-seminar --location austriaeast

# standardno okruženje, bez spremanja logova
az containerapp env create \
  --name mmos-env \
  --resource-group mmos-seminar \
  --location austriaeast \
  --environment-mode WorkloadProfiles \
  --logs-destination none
```

Na kraju ispisa treba pisati `"provisioningState": "Succeeded"`.

![Okruženje napravljeno u Cloud Shellu](slike/03-cloud-shell.png)

### 4.2. Aplikacija (portal)

**Container Apps → Create → Container App**

| Kartica | Polje | Vrijednost |
|---|---|---|
| Basics | Resource group | `mmos-seminar` |
| | Container app name | `mmos-terminal` |
| | Deployment source | Container image |
| | Region | Austria East |
| | Container Apps environment | `mmos-env` |
| Container | Use quickstart image | isključeno |
| | Image source | Docker Hub or other registries, Public |
| | Registry login server | `docker.io` |
| | Image and tag | `gabrielsmolic/mmos-terminal:1.1.0` |
| | CPU i memorija | 0.25 CPU, 0.5 Gi |
| | Environment variables | `MMOS_LOCATION` = `azure` |
| Ingress | Ingress | uključen, Accepting traffic from anywhere, HTTP |
| | Target port | `8080` |

Odabrati **Review + create**, pa **Create**.

![Kartica Basics](slike/04-azure-basics.png)
![Kartica Container](slike/05-azure-container.png)
![Kartica Ingress](slike/06-azure-ingress.png)

Nakon izrade u postavkama skaliranja postaviti najmanje 0 i najviše 1 repliku. Adresa aplikacije je na stranici *Overview*, pod *Application Url*.

![Aplikacija na Azureu](slike/07-azure-overview.png)

### 4.3. Isto kroz CLI (umjesto 4.2)

```sh
az containerapp create \
  --name mmos-terminal \
  --resource-group mmos-seminar \
  --environment mmos-env \
  --image docker.io/gabrielsmolic/mmos-terminal:1.1.0 \
  --cpu 0.25 --memory 0.5Gi \
  --min-replicas 0 --max-replicas 1 \
  --ingress external --target-port 8080 \
  --env-vars MMOS_LOCATION=azure

# ispis adrese aplikacije
az containerapp show --name mmos-terminal --resource-group mmos-seminar \
  --query properties.configuration.ingress.fqdn --output tsv
```

### 4.4. Objava nove verzije

```sh
az containerapp update --name mmos-terminal --resource-group mmos-seminar \
  --image docker.io/gabrielsmolic/mmos-terminal:1.1.0
```

## 5. Lako pamtljiva adresa (Netlify)

Azure adresa ima nasumičan dio, pa se ispred nje koristi Netlify kao proxy. Aplikaciju i dalje poslužuje Docker kontejner na Azureu.

1. U datoteku `netlify/_redirects` upisati svoju Azure adresu. Status `200` znači da se adresa u pregledniku ne mijenja:

   ```text
   /*  https://AZURE-ADRESA/:splat  200
   ```

2. Na https://app.netlify.com/drop povući folder `netlify` (samo njega, ne cijeli projekt).
3. U postavkama promijeniti ime stranice u `mmos-terminal`. Ime mora biti slobodno.

![Postavke na Netlifyju](slike/08-netlify.png)

4. Otvoriti https://mmos-terminal.netlify.app i upisati `whereami`. Odgovor je „Somewhere in Azure. On someone else's computer.”

![Objavljena aplikacija](slike/09-whereami.png)

## 6. Moguće greške

| Greška | Uzrok | Rješenje |
|---|---|---|
| `RequestDisallowedByAzure` | pretplata ne dopušta odabranu regiju | dopuštene regije pišu u portalu pod *Policy → Assignments*; ovdje je odabrana Austria East |
| `Azure Monitor Log Destination is not supported ... on express environments` | portal je sam napravio Express okruženje | okruženje napraviti kao u koraku 4.1, pa ga odabrati u portalu |
| „Page not found” na Netlifyju | nije objavljen folder s datotekom `_redirects` | ponoviti korak 5.2 |

## 7. Brisanje

```sh
# briše aplikaciju i okruženje na Azureu
az group delete --name mmos-seminar

# odjava s Docker Huba; token zatim obrisati i u postavkama računa
docker logout
```

## Izvori

- Upute za seminar: https://hackmd.io/@MatijaBuric/MMOS_sem01
- Bazna slika: https://hub.docker.com/r/nginxinc/nginx-unprivileged
- Azure Container Apps: https://learn.microsoft.com/en-us/azure/container-apps/
- Naredba `donut`: https://www.a1k0n.net/2011/07/20/donut-math.html
- Predmeti u naredbi `docker inspect`: https://www.inf.uniri.hr
