<div align='center'><img style="width:16%" src='./client/public/logo.png'/></div>

# Meme Game App
<h2>About the project</h2>

<p><b>Memezis</b>is a hilarious multiplayer online game that challenges players to showcase their sense of humor. In this game, participants are tasked with selecting the funniest meme from their deck that best fits a given situation. Once the memes are displayed, each player votes for the one they find most humorous, except their own.

<h3>Key Features:</h3>
<b>Unique Gameplay and Fun:</b><br>
• Every round of the game is a new experience with unique situations that make the game fun and engaging.
 
<b>Unique Sessions:</b><br>
• Create your own room (game session) and play with friends.

<b>Extensive Content Library:</b><br>
• With over 200 different scenarios and approximately 400 memes, the game boasts a vast repository of content that ensures a wide variety of humor and replayability (~80,000 combinations).

<b>Scoring and Winning:</b><br>
• Victory is a matter of wit and humor, players aim to collect the most points through the rounds by winning votes for their chosen memes. But the main thing is not to win, but to have fun and have a good time😉</p>

<!-- 👉 Live site: <a href='https://memezis.app/'>Memezis</a> -->

## Run with Docker

    docker compose up --build

- Client: http://localhost:3000
- Server (WebSocket): ws://localhost:5000
- Redis: localhost:6379

## Local development

Server:  cd server && npm install && npm run dev
Client:  cd client && npm install && cp .env.example .env && npm run dev

## Tech stack
React + TypeScript (Vite) · Node + Express + express-ws (TypeScript) · Redis · Docker

<br>

<h2>Screenshots of the Project 📸</h2>
<br>
<h3 align='center'>Game Page 🏡</h3>

<div align='center'>
<!-- <img src='./public/game.png'/> -->

</div>

<br><br>

<h3 align='center'>Page during the win 🏆</h3>

<div align='center'>
<!-- <img src='./public/winners-screen.png'/> -->
</div>
