-- Bootstrap the Partners document in existing CMS installations.
WITH initial AS (
  SELECT $partners$
{
  "title": "Партнёры Рублевки — специалисты для мероприятий",
  "description": "Партнёры загородного комплекса «Рублевка» для свадеб, банкетов, корпоративов и семейных торжеств.",
  "indexable": true,
  "heading": "Партнёры Рублевки",
  "subtitle": "Вместе создаём незабываемые истории",
  "intro": "У каждой прекрасной истории есть свои волшебники. Декораторы, фотографы, визажисты, ведущие и мастера своего дела помогают превращать ваши мечты в незабываемые события. Познакомьтесь с нашими партнёрами — людьми, которые создают красоту, настроение и особенные моменты",
  "photo": "banquet-hall",
  "directions": [
    {
      "id": "decorators",
      "name": "Декораторы и оформители",
      "description": "",
      "photo": "banquet-hall",
      "visible": true,
      "partners": []
    },
    {
      "id": "stylists",
      "name": "Визажисты и стилисты",
      "description": "",
      "photo": "banquet-hall",
      "visible": true,
      "partners": []
    },
    {
      "id": "photographers",
      "name": "Фотографы",
      "description": "",
      "photo": "oak-forest",
      "visible": true,
      "partners": []
    },
    {
      "id": "videographers",
      "name": "Видеографы",
      "description": "",
      "photo": "woodland-path",
      "visible": true,
      "partners": []
    },
    {
      "id": "hosts",
      "name": "Ведущие мероприятий",
      "description": "",
      "photo": "banquet-hall",
      "visible": true,
      "partners": []
    },
    {
      "id": "artists",
      "name": "Музыканты и артисты",
      "description": "",
      "photo": "banquet-hall",
      "visible": true,
      "partners": []
    },
    {
      "id": "planners",
      "name": "Организаторы мероприятий",
      "description": "",
      "photo": "banquet-hall",
      "visible": true,
      "partners": []
    },
    {
      "id": "confectioners",
      "name": "Кондитеры",
      "description": "",
      "photo": "banquet-hall",
      "visible": true,
      "partners": []
    },
    {
      "id": "florists",
      "name": "Флористы",
      "description": "",
      "photo": "gazebo-oaks",
      "visible": true,
      "partners": []
    },
    {
      "id": "others",
      "name": "Другие партнёры",
      "description": "",
      "photo": "oak-forest",
      "visible": true,
      "partners": []
    }
  ]
}
$partners$::jsonb AS content
)
INSERT INTO "cms_site_documents" ("key", "draft", "published")
SELECT 'partnery', content, content FROM initial
ON CONFLICT ("key") DO NOTHING;
