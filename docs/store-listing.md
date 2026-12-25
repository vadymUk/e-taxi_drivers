# e-taxi drivers — тексти для Google Play і App Store

Етап 12. Тексти готові до копіювання. Ліміти символів у дужках, усі поля в них вкладаються. Додаток пасажира має свій файл: `../e-taxi_persons/docs/store-listing.md`.

## Загальне

| Поле | Значення |
|---|---|
| Назва на телефоні | e-taxi drivers |
| Пакет / bundle id | `com.etaxi.drivers` |
| Категорія Google Play | Карти та навігація (Maps & Navigation) |
| Категорія App Store | Основна — Подорожі (Travel), додаткова — Навігація (Navigation) |
| Мови сторінки | українська (основна), англійська |
| Ціна | безкоштовно, без реклами й покупок у додатку |
| Політика конфіденційності | та сама адреса, що в `EXPO_PUBLIC_PRIVACY_POLICY_URL` |

---

## Українською

**Назва в магазині** (Google Play ≤ 30, App Store ≤ 30)
```
e-taxi drivers: поїздки поруч
```

**Короткий опис — Google Play** (≤ 80)
```
Замовлення поруч, ваша ціна й торг, оплата напряму без комісії.
```

**Підзаголовок — App Store** (≤ 30)
```
Замовлення поруч без комісії
```

**Рекламний текст — App Store** (≤ 170)
```
Вмикайте «На лінії», отримуйте замовлення поруч і пропонуйте свою ціну. Пасажир платить вам напряму — додаток не бере комісії.
```

**Ключові слова — App Store** (≤ 100, через кому без пробілів)
```
таксі,водій,замовлення,поїздки,перевезення,заробіток,пасажир,ціна,торг,трансфер,driver,taxi
```

**Повний опис** (≤ 4000)
```
e-taxi drivers — додаток для водіїв сервісу e-taxi. Пасажир сам пропонує ціну поїздки, а ви вирішуєте, чи брати замовлення, і можете запропонувати свою ціну.

ЯК ЦЕ ПРАЦЮЄ
• Увімкніть «На лінії» й оберіть радіус: 30, 75, 150 або 300 км.
• Отримуйте сповіщення про нові замовлення поруч. Замовлення видно списком і на карті.
• Пропонуйте ціну й час прибуття. Пасажир може погодитися або запропонувати іншу ціну.
• Коли пасажир обрав вас, пишіть йому в чаті або телефонуйте.
• Ведіть поїздку кнопками «Виїжджаю», «Я на місці», «Почати поїздку», «Завершити поїздку». Пасажир бачить вас на карті.
• Прокладайте маршрут однією кнопкою в Google Maps, Waze або Apple Maps.
• Беріть поїздки на пізніше: про заплановану поїздку додаток нагадає за 2 години.

ЧЕСНІ УМОВИ
• Без комісії: пасажир платить вам напряму, поза додатком: готівкою, карткою або переказом. Ціни в євро.
• Оцінки в обидва боки: пасажири оцінюють водіїв, водії — пасажирів.
• До початку поїздки від неї можна відмовитися, вказавши причину.
• На пасажира можна поскаржитися або заблокувати його.

ЗАРОБІТОК
• Сума й кількість поїздок за сьогодні, тиждень і місяць.
• Історія завершених поїздок з ціною та оцінкою.

ПРИВАТНІСТЬ
• Вхід за кодом з email, без пароля.
• Позиція передається лише тоді, коли ви «На лінії» або маєте активну поїздку. Поки триває передача, на Android видно постійне сповіщення. Вимкнули «На лінії» — передача зупинилася.
• Акаунт можна видалити просто в додатку.

Один акаунт працює і в e-taxi drivers, і в додатку для пасажирів e-taxi persons.

Водій сам відповідає за дозволи на перевезення пасажирів, яких вимагає законодавство його країни.

Мови: українська, англійська.
```

---

## English

**Store name** (≤ 30)
```
e-taxi drivers: rides nearby
```

**Short description — Google Play** (≤ 80)
```
Ride requests nearby, your price and haggling, paid directly with no commission.
```

**Subtitle — App Store** (≤ 30)
```
Rides nearby, no commission
```

**Promotional text — App Store** (≤ 170)
```
Go online, get ride requests near you and offer your own price. The passenger pays you directly — the app takes no commission.
```

**Keywords — App Store** (≤ 100)
```
taxi,driver,rides,ride requests,earnings,passenger,fare,offer,transfer,cab,carpool,chauffeur
```

**Full description** (≤ 4000)
```
e-taxi drivers is the app for e-taxi drivers. Passengers suggest their own fare, and you decide whether to take the ride or offer your own price.

HOW IT WORKS
• Go online and choose a radius: 30, 75, 150 or 300 km.
• Get notified about new ride requests nearby. See them as a list or on the map.
• Offer a price and an arrival time. The passenger can accept or suggest another price.
• Once the passenger picks you, chat or call them.
• Run the ride with one button per step: on my way, arrived, start ride, complete ride. The passenger sees you on the map.
• Start navigation in Google Maps, Waze or Apple Maps with one tap.
• Take rides for later: the app reminds you of a scheduled ride 2 hours before.

FAIR TERMS
• No commission: the passenger pays you directly, outside the app: cash, card or bank transfer. Prices are in euros.
• Ratings both ways: passengers rate drivers, drivers rate passengers.
• Before the ride starts you can withdraw from it, giving a reason.
• You can report or block a passenger.

EARNINGS
• Total and number of rides for today, this week and this month.
• History of completed rides with price and rating.

PRIVACY
• Sign in with a code sent to your email, no password.
• Your location is shared only while you are online or on an active ride. On Android a permanent notification is shown while sharing is on. Go offline and sharing stops.
• You can delete your account right in the app.

One account works in both e-taxi drivers and the passenger app, e-taxi persons.

Drivers are responsible for any passenger transport permits required by the law of their country.

Languages: Ukrainian, English.
```

---

## Google Play: декларація foreground service (тип location)

Play Console → «Вміст додатка» (App content) → «Дозволи для служб переднього плану» (Foreground service permissions). Тип: **Location**. Декларація **фонової** геопозиції не потрібна: додаток не просить `ACCESS_BACKGROUND_LOCATION`.

**Опис функції** (англійською, бо форму перевіряють англійською):
```
e-taxi drivers is a ride-hailing app for drivers. When the driver turns on "Online" (or has an accepted ride), the app starts a foreground service of type location that sends the driver's position to our server about every 15 seconds / 50 metres. This is needed so that (1) the driver gets push notifications about new ride requests within the chosen radius, and (2) during an accepted ride the passenger can see the approaching car on the map. The service is started only by an explicit user action, shows a permanent notification ("You are online — e-taxi drivers is sharing your location"), and stops when the driver goes offline and has no active ride, or signs out.
```

**Що буде, якщо служба зупиниться або відкладеться:**
```
If the service is stopped or deferred, the driver's position on the server goes stale: the driver stops receiving ride requests nearby or receives requests that are no longer near, and a passenger waiting for the car sees a wrong or frozen driver position. The task cannot be deferred because it must run continuously while the driver is online.
```

**Відео** (до 30 с, завантажити на YouTube як «Не в списку» й дати посилання):
1. Відкрити e-taxi drivers → вкладка «Замовлення».
2. Увімкнути «На лінії» → дозволити геопозицію → у шторці з'являється сповіщення «Ви на лінії».
3. Згорнути додаток — сповіщення лишається.
4. Повернутися й вимкнути «На лінії» — сповіщення зникає.

## App Store: опис дозволу на геопозицію

Уже прописано в `app.json` (плагін `expo-location`), поки лише англійською:
- `locationWhenInUsePermission` — навіщо позиція під час використання (замовлення поруч, відстань до посадки);
- `locationAlwaysAndWhenInUsePermission` — навіщо у фоні (замовлення поруч і позиція для пасажира, лише поки «На лінії» або в поїздці).

## Знімки екрана (робить власник)

Google Play: 2–8 знімків телефону, вертикально. App Store: точні розміри покаже App Store Connect (зараз головні — для iPhone 6,9″). Порядок:
1. «Замовлення» — список замовлень поруч, увімкнено «На лінії».
2. «Замовлення» — карта із замовленнями.
3. Вікно пропозиції: ціна та час прибуття.
4. Активна поїздка: карта з маршрутом і статусом.
5. Чат із пасажиром.
6. «Заробіток» за тиждень.

Перед знімками заповніть акаунт охайними даними (ім'я, авто) і зробіть 2–3 тестові замовлення в додатку пасажира.

## Відкриті питання перед поданням

- **Доступ для перевіряльників.** Google і Apple просять робочий вхід у додаток. Код приходить на email, тож перевіряльник його не отримає. Варіанти треба вирішити окремо: наприклад, окремий тестовий акаунт зі сталим кодом або інструкція в полі App access / Review Notes.
- **Ліцензії водіїв.** Магазини можуть спитати, як перевіряються водії (див. «Ризики» в `plan.md`). У тексті вже є рядок, що водій сам відповідає за дозволи.
- **Назва.** Перед поданням варто пошукати в обох магазинах «e-taxi»: якщо там уже є схожа назва, магазин може відхилити.
