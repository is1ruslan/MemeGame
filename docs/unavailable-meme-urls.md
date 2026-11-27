# Недоступные ссылки на мемы

Остатки старого списка из `client/src/memes.ts` (коммит `09250f24^`), которые не удалось открыть при перепроверке **2026-11-28**.

Всего в старом списке было 377 строк (376 уникальных URL). Из них сейчас отдают картинку **340**, не отдают — **36**, все с `www.meme-arsenal.com`.

## Как проверялось

- `Range: bytes=0-2047` GET с обычным браузерным User-Agent;
- засчитывался только ответ 200/206 **и** `Content-Type: image/*` **и** корректная сигнатура JPEG/PNG/GIF/WebP;
- каждая неудачная ссылка перепроверена отдельно, последовательно, 3 попытки с паузой 1.5 с.

Все 36 вернули **HTTP 403** стабильно — это ответ самого сайта (картинка удалена или закрыта), а не проблема сети.

## Список

| # | URL | Ответ |
|---:|---|---|
| 1 | https://www.meme-arsenal.com/memes/0bf37db7bf6dde499e5ffe9af9b92c36.jpg | HTTP 403 |
| 2 | https://www.meme-arsenal.com/memes/0f961e88d8324d7a71865b5c8f2f1a50.jpg | HTTP 403 |
| 3 | https://www.meme-arsenal.com/memes/23b17999cf804db7b668caef469c08ec.jpg | HTTP 403 |
| 4 | https://www.meme-arsenal.com/memes/2a3b62cc73c04d8ba11e13d516d8ef9e.jpg | HTTP 403 |
| 5 | https://www.meme-arsenal.com/memes/3199a183d247148d93b44921830b45ab.jpg | HTTP 403 |
| 6 | https://www.meme-arsenal.com/memes/35b357d19afd1bf098ee4b701461d63f.jpg | HTTP 403 |
| 7 | https://www.meme-arsenal.com/memes/3ed8c2113be649a083153031ce26d038.jpg | HTTP 403 |
| 8 | https://www.meme-arsenal.com/memes/4028ae07a1f4c74536675487d84b5f4d.jpg | HTTP 403 |
| 9 | https://www.meme-arsenal.com/memes/40917c5e63668038201ab2811ef51b58.jpg | HTTP 403 |
| 10 | https://www.meme-arsenal.com/memes/41bd4459acbf9e54bf79c901cebd5a13.jpg | HTTP 403 |
| 11 | https://www.meme-arsenal.com/memes/437d4949acfd676a8997472080f0747d.jpg | HTTP 403 |
| 12 | https://www.meme-arsenal.com/memes/45acf13efa8346929aed1a026fca5e25.jpg | HTTP 403 |
| 13 | https://www.meme-arsenal.com/memes/4e122ed8df47fee57726db739f08dadb.jpg | HTTP 403 |
| 14 | https://www.meme-arsenal.com/memes/5b8137ecbb2ae75fd5b0ec29ac5c6b90.jpg | HTTP 403 |
| 15 | https://www.meme-arsenal.com/memes/5feecdbc783e9e12a9d5840a7d3c1e4a.jpg | HTTP 403 |
| 16 | https://www.meme-arsenal.com/memes/70353be0a118e82545047a3a11d4f695.jpg | HTTP 403 |
| 17 | https://www.meme-arsenal.com/memes/7788185c3712b67a463f3b1d3df37a9e.jpg | HTTP 403 |
| 18 | https://www.meme-arsenal.com/memes/829df0bb8d2a1cc7279a04414c276762.jpg | HTTP 403 |
| 19 | https://www.meme-arsenal.com/memes/86b85f91a31e2a515772ba6e473780ed.jpg | HTTP 403 |
| 20 | https://www.meme-arsenal.com/memes/9383efd4121c531311d82c266db55bf9.jpg | HTTP 403 |
| 21 | https://www.meme-arsenal.com/memes/987fb410af8985ce5da0df8fc74ab692.jpg | HTTP 403 |
| 22 | https://www.meme-arsenal.com/memes/9a61971d445be8c87aae612d07a92883.jpg | HTTP 403 |
| 23 | https://www.meme-arsenal.com/memes/9bbe36a8836e2802cf99b973638852f6.jpg | HTTP 403 |
| 24 | https://www.meme-arsenal.com/memes/9c3dfb51d140e3b3eb6ff88e0436da4f.jpg | HTTP 403 |
| 25 | https://www.meme-arsenal.com/memes/a90664591d30f0d3c80f592dbabb9f4d.jpg | HTTP 403 |
| 26 | https://www.meme-arsenal.com/memes/b0299228e8165cc95007ba5a422000b4.jpg | HTTP 403 |
| 27 | https://www.meme-arsenal.com/memes/b970040410a3f1d4bf64fa7ec2e182a2.jpg | HTTP 403 |
| 28 | https://www.meme-arsenal.com/memes/c684ee40d21d6cef94cdbcdf49186386.jpg | HTTP 403 |
| 29 | https://www.meme-arsenal.com/memes/c80b5f0980ed909c31159de1817f11c1.jpg | HTTP 403 |
| 30 | https://www.meme-arsenal.com/memes/cdf481bd3f53e441d0d12f59c1550508.jpg | HTTP 403 |
| 31 | https://www.meme-arsenal.com/memes/d0641ff7e8a725a3eee66c53017b4c53.jpg | HTTP 403 |
| 32 | https://www.meme-arsenal.com/memes/d40928e3a9a826b8b49e8a8c0636fbcd.jpg | HTTP 403 |
| 33 | https://www.meme-arsenal.com/memes/d9b16c83a93a34e331daf6c19db2c9f5.jpg | HTTP 403 |
| 34 | https://www.meme-arsenal.com/memes/da3b5bfa21c7124a2da5b296c2b5068d.jpg | HTTP 403 |
| 35 | https://www.meme-arsenal.com/memes/e7c7f03ccb08816ca580e4e2e4edee97.jpg | HTTP 403 |
| 36 | https://www.meme-arsenal.com/memes/fe27f7ea77adbc5de8b041c6b5d577d8.jpg | HTTP 403 |

## Только ссылки

```
https://www.meme-arsenal.com/memes/0bf37db7bf6dde499e5ffe9af9b92c36.jpg
https://www.meme-arsenal.com/memes/0f961e88d8324d7a71865b5c8f2f1a50.jpg
https://www.meme-arsenal.com/memes/23b17999cf804db7b668caef469c08ec.jpg
https://www.meme-arsenal.com/memes/2a3b62cc73c04d8ba11e13d516d8ef9e.jpg
https://www.meme-arsenal.com/memes/3199a183d247148d93b44921830b45ab.jpg
https://www.meme-arsenal.com/memes/35b357d19afd1bf098ee4b701461d63f.jpg
https://www.meme-arsenal.com/memes/3ed8c2113be649a083153031ce26d038.jpg
https://www.meme-arsenal.com/memes/4028ae07a1f4c74536675487d84b5f4d.jpg
https://www.meme-arsenal.com/memes/40917c5e63668038201ab2811ef51b58.jpg
https://www.meme-arsenal.com/memes/41bd4459acbf9e54bf79c901cebd5a13.jpg
https://www.meme-arsenal.com/memes/437d4949acfd676a8997472080f0747d.jpg
https://www.meme-arsenal.com/memes/45acf13efa8346929aed1a026fca5e25.jpg
https://www.meme-arsenal.com/memes/4e122ed8df47fee57726db739f08dadb.jpg
https://www.meme-arsenal.com/memes/5b8137ecbb2ae75fd5b0ec29ac5c6b90.jpg
https://www.meme-arsenal.com/memes/5feecdbc783e9e12a9d5840a7d3c1e4a.jpg
https://www.meme-arsenal.com/memes/70353be0a118e82545047a3a11d4f695.jpg
https://www.meme-arsenal.com/memes/7788185c3712b67a463f3b1d3df37a9e.jpg
https://www.meme-arsenal.com/memes/829df0bb8d2a1cc7279a04414c276762.jpg
https://www.meme-arsenal.com/memes/86b85f91a31e2a515772ba6e473780ed.jpg
https://www.meme-arsenal.com/memes/9383efd4121c531311d82c266db55bf9.jpg
https://www.meme-arsenal.com/memes/987fb410af8985ce5da0df8fc74ab692.jpg
https://www.meme-arsenal.com/memes/9a61971d445be8c87aae612d07a92883.jpg
https://www.meme-arsenal.com/memes/9bbe36a8836e2802cf99b973638852f6.jpg
https://www.meme-arsenal.com/memes/9c3dfb51d140e3b3eb6ff88e0436da4f.jpg
https://www.meme-arsenal.com/memes/a90664591d30f0d3c80f592dbabb9f4d.jpg
https://www.meme-arsenal.com/memes/b0299228e8165cc95007ba5a422000b4.jpg
https://www.meme-arsenal.com/memes/b970040410a3f1d4bf64fa7ec2e182a2.jpg
https://www.meme-arsenal.com/memes/c684ee40d21d6cef94cdbcdf49186386.jpg
https://www.meme-arsenal.com/memes/c80b5f0980ed909c31159de1817f11c1.jpg
https://www.meme-arsenal.com/memes/cdf481bd3f53e441d0d12f59c1550508.jpg
https://www.meme-arsenal.com/memes/d0641ff7e8a725a3eee66c53017b4c53.jpg
https://www.meme-arsenal.com/memes/d40928e3a9a826b8b49e8a8c0636fbcd.jpg
https://www.meme-arsenal.com/memes/d9b16c83a93a34e331daf6c19db2c9f5.jpg
https://www.meme-arsenal.com/memes/da3b5bfa21c7124a2da5b296c2b5068d.jpg
https://www.meme-arsenal.com/memes/e7c7f03ccb08816ca580e4e2e4edee97.jpg
https://www.meme-arsenal.com/memes/fe27f7ea77adbc5de8b041c6b5d577d8.jpg
```
