import {
  curriculumFormat, curriculumVersion, defaultCurriculumPriority, defaultCurriculumStatus,
} from "../../schemas/curriculumSchemas";
import { lessonStatusSchema, prioritySchema } from "../../schemas/educationSchemas";
import type { Curriculum } from "../../types/curriculum";

export const curriculumExample: Curriculum = {
  format: curriculumFormat,
  schemaVersion: curriculumVersion,
  subjects: [{
    title: "Математика",
    courses: [{
      title: "Линейная алгебра",
      modules: [{
        title: "Векторы",
        lessons: [{
          title: "Сложение векторов", estimatedMinutes: 25,
          content: { theory: "Координаты векторов складывают покомпонентно.", practice: "Сложи (1, 2) и (3, 4)." },
        }],
      }],
    }],
  }],
};

export const curriculumAiInstruction = `Подготовь учебную программу в формате обмена Study System Curriculum версии ${curriculumVersion}.
Верни один валидный JSON-документ без комментариев, Markdown-обёртки и пояснений.

Обязательные поля:
- Корневой объект: format со значением "${curriculumFormat}", schemaVersion со значением ${curriculumVersion}, массив subjects.
- Направление: title и массив courses.
- Программа: title и массив modules.
- Блок: title и массив lessons.
- Урок: title и estimatedMinutes.

Необязательные поля:
- description (строка) у направления, программы и урока.
- priority у направления: ${prioritySchema.options.join(", ")}. По умолчанию ${defaultCurriculumPriority}.
- status у урока: ${lessonStatusSchema.options.join(", ")}. По умолчанию ${defaultCurriculumStatus}.
- content у урока: объект с необязательными строками theory, practice и review в Markdown.
- resources у урока: массив объектов с title, url (HTTP или HTTPS), type (website, book, video, documentation, other)
  и необязательным description. Добавляй только известные публичные ссылки.

Названия должны быть непустыми. Размести блоки и уроки в порядке прохождения, от предпосылок к более сложным темам.
Укажи реалистичную ориентировочную продолжительность каждого урока положительным целым числом минут.
Не добавляй внутренние идентификаторы, поля порядка или другие поля вне схемы.
Не выдумывай прогресс, фактическое время занятий и историю. Указывай status только при наличии сведений от пользователя.
Не добавляй личные конспекты, ссылки на личные чаты и заметки сессий.

Пример:
${JSON.stringify(curriculumExample, null, 2)}`;
