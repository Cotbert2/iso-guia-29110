#!/bin/sh
set -eu
export DEBIAN_FRONTEND=noninteractive

apt-get -o Acquire::Retries=3 update
apt-get -o DPkg::Lock::Timeout=120 install -y docker.io docker-compose-v2 jq
snap install aws-cli --channel=v2/stable --classic
systemctl enable --now docker
snap refresh amazon-ssm-agent
install -d -m 0700 /opt/iso-guia
