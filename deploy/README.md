# Апи Домик — Инструкция по деплою на VPS

## Содержание

1. [Выбор и аренда сервера](#1-выбор-и-аренда-сервера)
2. [Регистрация домена и DNS](#2-регистрация-домена-и-dns)
3. [Загрузка файлов на сервер](#3-загрузка-файлов-на-сервер)
4. [Запуск setup-vps.sh](#4-запуск-setup-vpssh)
5. [Настройка .env](#5-настройка-env)
6. [Получение SSL-сертификата](#6-получение-ssl-сертификата)
7. [Запуск проекта](#7-запуск-проекта)
8. [Обновление проекта](#8-обновление-проекта)
9. [Мониторинг и логи](#9-мониторинг-и-логи)
10. [Примерные расходы](#10-примерные-расходы)

---

## 1. Выбор и аренда сервера

**Рекомендуемый провайдер:** [Selectel](https://selectel.ru) или [TimeWeb Cloud](https://timeweb.cloud)

**Минимальная конфигурация (старт):**
- CPU: 2 vCPU
- RAM: 4 GB
- Диск: 40 GB SSD
- ОС: Ubuntu 22.04 LTS
- Стоимость: ~900–1 100 руб./мес.

**Рекомендуемая конфигурация (100+ пользователей):**
- CPU: 4 vCPU
- RAM: 8 GB
- Диск: 80 GB SSD
- ОС: Ubuntu 22.04 LTS
- Стоимость: ~1 700–2 000 руб./мес.

### Шаги в панели Selectel:

1. Зарегистрируйтесь на [selectel.ru](https://selectel.ru)
2. Перейдите в **Cloud Platform → Серверы → Создать сервер**
3. Выберите образ **Ubuntu 22.04**
4. Укажите конфигурацию (4 CPU / 8 GB рекомендуется)
5. Добавьте SSH-ключ (или запомните пароль root)
6. Создайте сервер и запишите публичный IP-адрес

---

## 2. Регистрация домена и DNS

**Рекомендуемые регистраторы:**
- [reg.ru](https://reg.ru) — домен .ru ~200 руб./год
- [nic.ru](https://nic.ru)
- [2domains.ru](https://2domains.ru)

**Настройка DNS после получения IP сервера:**

В панели управления доменом добавьте A-записи:

```
Тип    Имя    Значение            TTL
A      @      <IP вашего сервера>  300
A      www    <IP вашего сервера>  300
```

Изменения DNS propagate за 15 минут — 48 часов. Проверить:

```bash
# Проверить что домен резолвится в ваш IP:
nslookup your-domain.ru
# или
dig your-domain.ru A
```

---

## 3. Загрузка файлов на сервер

### Вариант А — через Git (рекомендуется)

```bash
# На сервере (подключитесь по SSH):
ssh root@<IP>

# Установите git и клонируйте репозиторий:
apt-get update && apt-get install -y git
git clone https://github.com/your-username/apidome.git /opt/apidome
cd /opt/apidome
```

### Вариант Б — через SCP (загрузка с локального компьютера)

```bash
# На вашем локальном компьютере (Windows: используйте Git Bash или WSL):
# Создайте архив проекта (исключите node_modules и .git):
cd "C:/Users/pchel/Desktop/апи домик"
tar --exclude='./node_modules' \
    --exclude='./.git' \
    --exclude='./backend/node_modules' \
    --exclude='./frontend/node_modules' \
    -czf apidome.tar.gz .

# Загрузите на сервер:
scp apidome.tar.gz root@<IP>:/opt/

# На сервере распакуйте:
ssh root@<IP>
mkdir -p /opt/apidome
tar -xzf /opt/apidome.tar.gz -C /opt/apidome
rm /opt/apidome.tar.gz
```

---

## 4. Запуск setup-vps.sh

```bash
# Подключитесь к серверу:
ssh root@<IP>

# Перейдите в директорию проекта:
cd /opt/apidome

# Задайте домен и запустите скрипт:
export DOMAIN="your-domain.ru"
bash deploy/setup-vps.sh
```

Скрипт автоматически:
- Обновит систему
- Установит Docker и Docker Compose
- Установит nginx и certbot
- Настроит firewall (ufw)
- Создаст `.env` шаблон
- Создаст systemd-сервис `apidome.service`
- Попытается получить SSL-сертификат

> **Важно:** Если DNS ещё не настроен, certbot завершится с ошибкой — это нормально. SSL настроите вручную после настройки DNS (шаг 6).

---

## 5. Настройка .env

После запуска скрипта отредактируйте файл `.env`:

```bash
nano /opt/apidome/.env
```

Замените все значения `CHANGEME` на реальные:

```env
# Пароли (генерация сильного пароля):
# openssl rand -base64 32

POSTGRES_PASSWORD=<сгенерируйте сильный пароль>
REDIS_PASSWORD=<сгенерируйте сильный пароль>
MINIO_ROOT_PASSWORD=<сгенерируйте сильный пароль>

# JWT секреты (генерация: openssl rand -hex 64):
JWT_SECRET=<64-символьный секрет>
JWT_REFRESH_SECRET=<другой 64-символьный секрет>

# URL вашего домена:
FRONTEND_URL=https://your-domain.ru
WS_URL=wss://your-domain.ru
MINIO_PUBLIC_URL=https://your-domain.ru/media

# VAPID ключи для Web Push-уведомлений:
# Генерация: cd backend && npx web-push generate-vapid-keys
VAPID_PUBLIC_KEY=<ваш публичный VAPID ключ>
VAPID_PRIVATE_KEY=<ваш приватный VAPID ключ>
```

После редактирования сохраните файл (`Ctrl+O`, `Enter`, `Ctrl+X`).

### Настройка nginx.conf

Замените `DOMAIN` на ваш реальный домен во всём файле:

```bash
sed -i 's/DOMAIN/your-domain.ru/g' /opt/apidome/nginx/nginx.conf
```

---

## 6. Получение SSL-сертификата

> Выполняйте **только после того, как DNS A-записи начнут резолвиться** в IP вашего сервера!

```bash
# Проверьте, что домен указывает на ваш сервер:
curl -I http://your-domain.ru

# Получите SSL-сертификат:
certbot certonly \
  --standalone \
  --non-interactive \
  --agree-tos \
  --email admin@your-domain.ru \
  -d your-domain.ru \
  -d www.your-domain.ru

# Проверьте что сертификаты созданы:
ls /etc/letsencrypt/live/your-domain.ru/
```

Настройте символическую ссылку для Docker:

```bash
ln -sfn /etc/letsencrypt /opt/apidome/certbot/conf
```

Настройте автопродление:

```bash
# Добавьте в cron (продление + перезагрузка nginx внутри Docker):
(crontab -l 2>/dev/null; echo "0 3 * * * certbot renew --quiet --post-hook 'docker exec apidome_nginx nginx -s reload'") | crontab -
```

---

## 7. Запуск проекта

```bash
cd /opt/apidome

# Запустить весь стек (production профиль):
docker compose -p apidome --profile production up -d --build

# Проверить статус контейнеров:
docker compose -p apidome --profile production ps

# Проверить логи:
docker compose -p apidome --profile production logs -f
```

Через systemd:

```bash
systemctl start apidome
systemctl status apidome

# Включить автозапуск при перезагрузке сервера:
systemctl enable apidome
```

Проверьте работу сайта:

```bash
curl -I https://your-domain.ru
# Должен вернуть HTTP 200
```

---

## 8. Обновление проекта

```bash
cd /opt/apidome
bash deploy/update.sh
```

Скрипт выполнит:
1. `git pull` — скачает новый код
2. `docker compose build` — пересоберёт образы
3. `docker compose up -d` — обновит контейнеры
4. Очистит старые образы
5. Покажет логи

---

## 9. Мониторинг и логи

```bash
# Логи всех сервисов:
docker compose -p apidome --profile production logs -f

# Логи только backend:
docker compose -p apidome --profile production logs -f backend

# Логи nginx:
docker compose -p apidome --profile production logs -f nginx

# Статус контейнеров:
docker compose -p apidome --profile production ps

# Потребление ресурсов:
docker stats

# Использование диска:
df -h
du -sh /opt/apidome/
docker system df
```

### Полезные команды

```bash
# Перезапустить один сервис:
docker compose -p apidome --profile production restart backend

# Войти в контейнер backend:
docker exec -it apidome_backend sh

# Войти в PostgreSQL:
docker exec -it apidome_postgres psql -U apidome -d apidome

# Посмотреть размер данных MinIO:
docker exec -it apidome_minio du -sh /data

# Бэкап базы данных:
docker exec apidome_postgres pg_dump -U apidome apidome > backup_$(date +%Y%m%d).sql
```

---

## 10. Примерные расходы

| Статья                          | Стоимость             |
|---------------------------------|-----------------------|
| VPS Selectel (4 CPU / 8 GB)    | ~1 700–2 000 руб./мес |
| VPS Selectel (2 CPU / 4 GB)    | ~900–1 100 руб./мес  |
| Домен .ru (reg.ru)             | ~200–300 руб./год    |
| SSL-сертификат (Let's Encrypt) | Бесплатно             |
| Бэкапы (опционально)           | ~200–300 руб./мес    |
| **Итого (минимум)**            | **~1 100 руб./мес**  |
| **Итого (рекомендуется)**      | **~1 800–2 300 руб./мес** |

---

## Решение типичных проблем

### Ошибка "502 Bad Gateway"
```bash
# Проверьте что backend запущен:
docker compose -p apidome --profile production ps
docker compose -p apidome --profile production logs backend
```

### Ошибка получения SSL-сертификата
```bash
# Убедитесь что DNS настроен:
nslookup your-domain.ru

# Убедитесь что порт 80 открыт:
ufw status
curl http://your-domain.ru

# Проверьте что Docker nginx не занял порт 80 до получения сертификата:
docker compose -p apidome --profile production stop nginx
certbot certonly --standalone -d your-domain.ru
docker compose -p apidome --profile production start nginx
```

### Ошибка "permission denied" при запуске docker
```bash
# Добавьте пользователя в группу docker (если не root):
usermod -aG docker $USER
newgrp docker
```

### MinIO фото не отображаются
```bash
# Проверьте MINIO_PUBLIC_URL в .env — должен быть https://your-domain.ru/media
# Проверьте логи MinIO:
docker compose -p apidome --profile production logs minio

# Убедитесь что бакет apidome-media имеет публичную политику:
docker exec -it apidome_minio mc alias set local http://localhost:9000 $MINIO_ROOT_USER $MINIO_ROOT_PASSWORD
docker exec -it apidome_minio mc policy set download local/apidome-media
```
