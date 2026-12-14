#!/bin/sh
# Pokreće se pri svakom startu kontejnera, prije nginxa (nginx-ova ulazna točka
# izvršava sve skripte iz /docker-entrypoint.d/).
#
# Iz varijabli okoline MMOS_LOCATION i APP_VERSION složi /tmp/mmos-env.json,
# koji nginx poslužuje kao /env.json. Terminal ga čita za `whereami` i `uname -a`.
set -eu

# Dopuštene su samo poznate lokacije; sve ostalo postaje "local".
case "${MMOS_LOCATION:-local}" in
  azure) location="azure" ;;
  *)     location="local" ;;
esac

# Iz verzije se izbacuje sve osim slova, brojki i . _ - (da JSON ostane ispravan).
version=$(printf '%s' "${APP_VERSION:-dev}" | tr -cd 'A-Za-z0-9._-')

printf '{"location":"%s","version":"%s"}\n' "$location" "$version" > /tmp/mmos-env.json
echo "40-mmos-env.sh: location=$location version=$version"
