#!/usr/bin/env bash
# Первоначальная настройка проекта Апи Домик

set -euo pipefail

echo "🐝 Апи Домик — Setup"
echo "===================="

# 1. Скопировать .env
if [ ! -f .env ]; then
  cp .env.example .env
  echo "✅ Создан .env — заполните переменные!"
else
  echo "ℹ️  .env уже существует"
fi

# 2. Установить зависимости backend
echo ""
echo "📦 Backend dependencies..."
cd backend && bun install && cd ..

# 3. Установить зависимости frontend
echo ""
echo "📦 Frontend dependencies..."
cd frontend && npm install && cd ..

# 4. Запустить БД и Redis
echo ""
echo "🐳 Запуск PostgreSQL и Redis..."
docker compose up -d postgres redis minio

# 5. Ждём готовности БД
echo "⏳ Ожидание PostgreSQL..."
sleep 5

echo ""
echo "✅ Готово!"
echo ""
echo "Следующие шаги:"
echo "  1. Заполните .env (JWT_SECRET, пароли и т.д.)"
echo "  2. cd backend && bun dev"
echo "  3. cd frontend && npm run dev"
echo "  4. Откройте http://localhost:5173"
