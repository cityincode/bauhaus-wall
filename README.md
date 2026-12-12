# Bauhaus Wall

[![Still from the film](film/poster.jpg)](https://cityincode.github.io/bauhaus-wall/)

**[Open it live](https://cityincode.github.io/bauhaus-wall/)** in a browser or on a Quest. **[Watch the film](film/bauhaus-wall-film.mp4)**, shot in a simulated room.

Touch a wall and a drawing divides it, after Sol LeWitt: *divide each rectangle, colour two cells.* Lines leave your fingertip, run to the edges of the wall and stop at windows, doors and pictures. Touch a cell to divide it again.

Designed for Quest in mixed reality. Tested in Meta's Quest simulator (IWER), not yet on a headset.

## Run

```sh
npm install
npm run dev
```

- **Browser:** click the wall, drag to look around, press C to clear.
- **Simulated headset:** press the button. Pull the trigger to touch a wall, squeeze the grip to clear. `?room=bedroom`, `home_office`, `conference_room`, `kitchen` and others pick the room, and `?clean` hides the simulator controls.
- **Quest:** open the page in the Quest browser over https. The room has to be scanned in the headset first. Touch the wall with a fingertip, or pinch or pull the trigger to touch from a distance.

`node layout.test.mjs` checks the rule itself.

## Film

`film.html?shot=touch` plays one shot in the simulator and `scripts/film.cjs` renders it frame by frame. Shots are in `src/shots.js`. The hand model is from the WebXR Input Profiles project (MIT).

## Licence

Code: MIT. JetBrains Mono: SIL Open Font License.
