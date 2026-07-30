import os

# Указываем целевую папку и искомую фразу
ROOT_DIR = r"F:\YandexGame\tab"
TARGET_PHRASE = "ПАР"

# Расширения файлов, которые стоит проверять (при необходимости добавьте свои)
TEXT_EXTENSIONS = {'.js', '.json', '.txt', '.html', '.css', '.md', '.xml', '.ts', '.csv'}

def search_phrase_in_files(root_path, phrase):
    found_count = 0
    print(f"Начинаем поиск фразы '{phrase}' внутри файлов в {root_path}...\n")

    for root, _, files in os.walk(root_path):
        for file in files:
            ext = os.path.splitext(file)[1].lower()
            
            # Проверяем только текстовые/исходные файлы
            if ext in TEXT_EXTENSIONS:
                file_path = os.path.join(root, file)
                
                # Пробуем прочесть файл в разных кодировках
                for encoding in ['utf-8', 'utf-8-sig', 'cp1251', 'latin-1']:
                    try:
                        with open(file_path, 'r', encoding=encoding) as f:
                            for line_num, line in enumerate(f, 1):
                                if phrase.lower() in line.lower():
                                    found_count += 1
                                    # Выводим имя файла, номер строки и саму строку (без лишних пробелов)
                                    print(f"Файл: {file_path}")
                                    print(f"  └─ Строка {line_num}: {line.strip()}\n")
                        # Если файл успешно прочитан, дальше кодировки менять не нужно
                        break
                    except (UnicodeDecodeError, PermissionError):
                        continue

    print(f"Поиск завершен. Всего найдено совпадений: {found_count}")

if __name__ == "__main__":
    if not os.path.exists(ROOT_DIR):
        print(f"Ошибка: Путь {ROOT_DIR} не найден. Проверьте правильность пути.")
    else:
        search_phrase_in_files(ROOT_DIR, TARGET_PHRASE)