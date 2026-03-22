# АПИ-ДОМИК — Деплой на VPS

Пошаговая инструкция по развёртыванию мессенджера АПИ-ДОМИК на Ubuntu VDS.

---

## Шаг 1: Купить VDS

**Минимальные требования:** Ubuntu 22.04, 2 GB RAM, 20 GB SSD, 1 vCPU.
**Рекомендуется:** 4 GB RAM, 40 GB SSD, 2 vCPU.

Рекомендуемые провайдеры:
- [Aeza](https://aeza.net) — недорого, хорошая сеть
- [Timeweb](https://timeweb.cloud) — удобная панель, поддержка на русском
- [Selectel](https://selectel.ru) — надёжно, гибкие тарифы

После создания сервера запишите публичный IP-адрес.

---

## Шаг 2: Купить домен

Рекомендуемые регистраторы:
- [reg.ru](https://reg.ru) — домен .ru от ~200 руб./год
- [nic.ru](https://nic.ru)

---

## Шаг 3: Настроить DNS

В панели управления доменом создайте A-записи:

```
Тип   Имя   Значение             TTL
A     @     <IP вашего сервера>  300
A     www   <IP вашего сервера>  300
```

Подождите 15–60 минут до распространения DNS. Проверить:

```bash
nslookup apidome.ru
```

---

## Шаг 4: Подключиться по SSH

```bash
ssh root@<IP вашего сервера>
```

---

## Шаг 5: Запустить setup.sh

Загрузите проект на сервер и запустите скрипт установки:

```bash
# Загрузить проект (с локального компьютера):
scp -r /path/to/apidome root@<IP>:/opt/apidome

# На сервере:
cd /opt/apidome
bash deploy/setup.sh
```

Скрипт установит Docker, Docker Compose и Certbot.

---

## Шаг 6: Настроить SSL через Certbot

После того как DNS начнёт резолвиться в IP сервера:

```bash
# Получить SSL-сертификат:
certbot certonly --standalone -d apidome.ru -d www.apidome.ru

# Проверить что сертификаты созданы:
ls /etc/letsencrypt/live/apidome.ru/

# Создать символическую ссылку для Docker:
mkdir -p /opt/apidome/certbot/conf
ln -sfn /etc/letsencrypt /opt/apidome/certbot/conf

# Настроить автопродление:
(crontab -l 2>/dev/null; echo "0 3 * * * certbot renew --quiet --post-hook 'docker exec apidome_nginx nginx -s reload'") | crontab -
```

---

## Шаг 7: Создать .env.prod с реальными секретами

```bash
cd /opt/apidome
cp .env.prod.example .env.prod
nano .env.prod
```

Замените все `CHANGE_ME` значения на реальные:

```bash
# Генерация JWT секретов:
openssl rand -hex 64

# Генерация паролей:
openssl rand -base64 32

# Генерация VAPID ключей (выполнить в папке backend):
cd /opt/apidome/backend && npx web-push generate-vapid-keys
```

Пример заполненного `.env.prod`:

```env
JWT_SECRET=8f3a2b1c...64 символа...
JWT_REFRESH_SECRET=9d4e5f6a...64 символа...
NODE_ENV=production
PORT=3000

POSTGRES_DB=apidome
POSTGRES_USER=apidome
POSTGRES_PASSWORD=StrongPass!2024

REDIS_PASSWORD=AnotherStrongPass!

MINIO_ROOT_USER=apidome
MINIO_ROOT_PASSWORD=MinioPass!2024
MINIO_BUCKET=apidome-media

FRONTEND_URL=https://apidome.ru
WS_URL=wss://apidome.ru
MINIO_PUBLIC_URL=https://apidome.ru/media

VAPID_PUBLIC_KEY=BK...
VAPID_PRIVATE_KEY=...
```

Замените `DOMAIN` в nginx-конфиге:

```bash
sed -i 's/DOMAIN/apidome.ru/g' /opt/apidome/nginx/nginx.conf
```

---

## Шаг 8: Запустить docker compose

```bash
cd /opt/apidome
docker compose -p apidome -f docker-compose.prod.yml up -d --build
```

Проверить статус:

```bash
docker compose -p apidome -f docker-compose.prod.yml ps
docker compose -p apidome -f docker-compose.prod.yml logs -f
```

---

## Шаг 9: Проверить работу

```bash
# Сайт должен открываться:
curl -I https://apidome.ru

# Health-check бэкенда:
curl https://apidome.ru/api/health

# Статус контейнеров:
docker ps
```

Откройте браузер и перейдите на `https://apidome.ru`.

---

## Troubleshooting

### 502 Bad Gateway
```bash
# Проверьте логи бэкенда:
docker compose -p apidome -f docker-compose.prod.yml logs backend

# Проверьте что контейнеры запущены:
docker compose -p apidome -f docker-compose.prod.yml ps
```

### Ошибка SSL-сертификата
```bash
# Убедитесь что DNS настроен правильно:
nslookup apidome.ru

# Убедитесь что порт 80 открыт (certbot использует его для верификации):
# Остановите nginx Docker перед получением сертификата:
docker compose -p apidome -f docker-compose.prod.yml stop nginx
certbot certonly --standalone -d apidome.ru
docker compose -p apidome -f docker-compose.prod.yml start nginx
```

### MinIO: фото не отображаются
```bash
# Проверьте MINIO_PUBLIC_URL в .env.prod — должен быть https://apidome.ru/media

# Установить публичную политику на бакет:
docker exec -it apidome_minio mc alias set local http://localhost:9000 $MINIO_ROOT_USER $MINIO_ROOT_PASSWORD
docker exec -it apidome_minio mc policy set download local/apidome-media
```

### Бэкенд не подключается к БД
```bash
# Проверьте что PostgreSQL здоров:
docker compose -p apidome -f docker-compose.prod.yml ps postgres

# Проверьте переменные DATABASE_URL в .env.prod
docker compose -p apidome -f docker-compose.prod.yml logs backend | grep -i "error\|connect"
```

### Перезапуск отдельного сервиса
```bash
docker compose -p apidome -f docker-compose.prod.yml restart backend
docker compose -p apidome -f docker-compose.prod.yml restart nginx
```

### Обновление проекта
```bash
cd /opt/apidome
git pull
docker compose -p apidome -f docker-compose.prod.yml up -d --build
docker image prune -f
```

### Бэкап базы данных
```bash
docker exec apidome_postgres pg_dump -U apidome apidome > backup_$(date +%Y%m%d).sql
```

---

## Полезные команды

```bash
# Логи конкретного сервиса:
docker compose -p apidome -f docker-compose.prod.yml logs -f backend
docker compose -p apidome -f docker-compose.prod.yml logs -f nginx

# Войти в контейнер:
docker exec -it apidome_backend sh
docker exec -it apidome_postgres psql -U apidome -d apidome

# Потребление ресурсов:
docker stats

# Использование диска:
docker system df
df -h
```
