# Как опубликовать CodeExpiry

## 1. Проверка на своём ПК

Распакуй архив исходников и открой папку CodeExpiry в VS Code.
Установи Node.js (рекомендуется версия 24).
В терминале этой папки выполни:

    npm test
    npm run check

Нажми F5 — запустится отдельное окно редактора с расширением.
Создай временный пустой проект с файлом example.js и комментариями:

    // @expires 2000-01-01 owner=dev: Remove temporary fallback
    // @expires 2099-01-01: Review feature flag
    // @expires 2000-02-30: Invalid date example

Проверь список CodeExpiry слева и Problems. Первый маркер просрочен,
второй активен, третий содержит ошибку даты. На первом маркере нажми
Ctrl+. и выбери продление; дата изменится, а renewals станет 1.
Проверь экспорт JSON и команду Insert Expiry Marker.

## 2. Создание репозитория GitHub

1. Зарегистрируйся или войди на https://github.com/.
2. Нажми New repository. Имя: CodeExpiry. Видимость: Public.
3. Не добавляй README, .gitignore и лицензию: они уже в проекте.
4. В package.json замени codeexpiry-local на свой идентификатор издателя,
   если будешь размещать расширение в Marketplace. Добавь ссылки:
   repository: {"type":"git","url":"https://github.com/ТВОЙ_НИК/CodeExpiry.git"}.
   Подставь свой реальный ник, не копируй это поле буквально.
5. В LICENSE при необходимости укажи своё имя или псевдоним вместо
   CodeExpiry contributors. Сохрани существующие лицензионные условия.
6. Открой терминал в папке исходников и выполни:

    git init
    git add .
    git commit -m "Initial release: CodeExpiry v1.0.0"
    git branch -M main
    git remote add origin https://github.com/ТВОЙ_НИК/CodeExpiry.git
    git push -u origin main

Вместо команд можно загрузить файлы через веб-интерфейс GitHub, но
сохрани структуру папок, в том числе .github/workflows.

## 3. Первый релиз

Проверь зелёный статус GitHub Actions. Затем:

    npm run package

В корне появится codeexpiry-1.0.0.vsix. На странице GitHub-репозитория
открой Releases → Draft a new release, укажи тег v1.0.0 и название
CodeExpiry v1.0.0, приложи файл VSIX и опубликуй релиз.
Текст релиза возьми из CHANGELOG.md.

Пользователи смогут установить VSIX через Extensions → … → Install from VSIX.

## 4. Marketplace (по желанию)

GitHub и VS Code Marketplace — разные площадки. Для Marketplace нужен свой
аккаунт издателя и уникальный идентификатор publisher. Уточни актуальную
процедуру авторизации и публикации в официальной документации:
https://code.visualstudio.com/api/working-with-extensions/publishing-extension

Идентификатор издателя в проекте codeexpiry-local служит для локальной
установки, он не является зарегистрированным издателем. Перед публичной
публикацией замени его, пересобери VSIX и проверь доступность имени.

## Настройка профиля GitHub

Описание репозитория:
Expiry dates and renewal budgets for temporary code — VS Code extension + CLI.

Темы: vscode-extension, javascript, technical-debt, developer-tools, cli,
open-source, github-actions.

## Проверка идей и отличия

Существуют TODO Expiry (VS Code), expiring-todo-comments-action (GitHub)
и правило expiring-todo-comments в ESLint Unicorn. CodeExpiry объединяет
отслеживание владельца, бюджет продлений, быстрый фикс срока, экспорт и CLI.
Это самостоятельная реализация, а не гарантия абсолютной уникальности.
Документация и результаты поиска в docs/COMPARISON.md.
