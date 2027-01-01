# How it is made

The page is a 3D simulation made from three things: a public laser survey of the coast, 99 photographs and 7 videos taken on the rocks on the morning
of 27 December 2026, and a sea that is computed while you look. This is the way from the first two to the page. The photographs
themselves are not public, so the tools that read them are not in this repository.

## 1. The shape, from the air

In 2018 the Government of Canada had this coast measured by laser from an aeroplane: about 50 points on every square metre of rock,
and the sea bed near the shore down to about 14 metres. The lanes in which it was flown did not quite agree here. They lay up to 55 cm
apart, and were moved onto each other until they agreed to 1.5 cm.

![The survey's points seen from the rocks: the ledges and the lighthouse are there, but only as coloured dots with gaps between them](survey-dots.jpg)

*The survey alone, seen from where the page begins. The shapes are right, but they are only dots. A laser that looks down sees little of a
steep face, and nothing of the grain.*

![A map of the point in relief: grey rock, and round it the sea bed coloured by depth](sea-bed.jpg)

*Rock and sea bed as the survey has them. What is grey in the water was not measured; the depth there is chosen. The shape of the bed
decides where the swell breaks.*

## 2. The photographs, laid on it

From what the photographs have in common a program works out where each was taken from and how the rock in them stands in space.
56 of them lock into one model. That model has no size of its own, so it was moved, turned and scaled until it fitted the survey. Half
of its points then lie within 1.2 cm of the survey on the flat slab, and within 4.4 cm on the steep wall of the gully.

Where the photographs show the rock, its shape was refined from them and its colour taken from them. Where they don't, the shape is the
survey's, and cracks, grain and colour are made up to look like the rock beside it.

## 3. The light, taken out and put back

A photograph of a rock holds two things at once: its colour and that morning's light. The sun stood 20.4 degrees high at 11:07, and the
sky was measured from the photographs all round. So for every point it is known how much light reached it, and whether it lay in shade.
That light was divided out. What is left is the rock's own colour, and the page puts the same light back.

![The slab's colours with the light divided out, spread flat, with the cracks and the grain](rock-colour.jpg)

*The slab at the start, as the page keeps it: colour alone, laid out flat. Some trace of the light stays where the shadows' edges were.*

One tone curve leads from light to what the screen shows. It is the same curve with which the photographs were read, only the other way
round, so what comes from a photograph comes back as that photograph shows it.

## 4. The sea, computed

Nothing of the moving water is recorded. `daedala/solvers/swe` solves the shallow-water equations on the graphics card sixty times a
second, on cells of 1 metre outside and 25 centimetres among the rocks. The bed under it is the survey's, and the rocks it meets are the
page's own. A swell comes in from the south. The buoy off Halifax and a wave model gave its height, its period and its direction, and it
was then tuned beside the photographs. It rises where the ground rises, breaks, runs up the ledges and drains off them. Wind waves from
`daedala/solvers/windwaves` lie on top.

How high the calm sea stood that morning was measured too. In four videos the waterline on steep rock was read 556 times, in 13 columns of
the picture at four places, and compared with the survey's heights. What the solved water does on the same lines of sight was taken off.
The four places gave 0.47 to 0.67 metres, 0.55 in the mean (standard error 0.04). With the errors of the survey, the cameras and the solver
that is good to about a tenth of a metre.

The foam goes where the computed water carries it. How its patches look, tear and fade was fitted to a burst of 32 photographs taken
within ten seconds, and to the videos. The storm at the end of the slider is chosen: nobody photographed one that day.

## 5. Clouds and rain

A second slider turns the clear morning into an overcast day and then into heavy rain. At its left end the page draws exactly the
morning of the photographs.

The clouds are made up. How bright an overcast sky is from the horizon upwards, and how light falls under it, was measured on four
photographs taken here on another day, 19 November 2024, at 14:42. Under clouds the sun's own light goes, its shadows go with it, and the
gold of that morning is taken out of the rock's colours.

The rain follows known laws. How many drops of each size there are comes from Marshall and Palmer (1948), how fast each size falls from
Atlas, Srivastava and Sekhon (1973), and from the same sizes follows how much the rain dims the far shore. So the number of rings on a
pool fits the rate of the rain, which goes up to 25 millimetres an hour. Rock turns dark and shines along the line of sight, hollows
fill, and puddles stand where the shape of the rock holds water.

## 6. What else stands there

- **The lighthouse** is built after photographs and the survey. Its walls near the ground carry the stickers, the writing and the plaque
  as they were that day.
- **The viewing deck** is newer than the survey and was built after photographs. The restaurant and the white house on the ridge have the
  survey's or the map's plan. The village is simple bodies raised from the map's ground plans to the survey's heights
  (`tools/village`, `tools/house`), painted after one photograph from the lighthouse.
- **The sky and the far shore** are the photographs' own. The far shore hangs at its real distance.
- **The land behind** is the survey's and the national elevation model's, coarser with the distance.

## 7. How it was judged

The page can be seen through the camera of any of the photographs, and the two laid side by side or one over the other. That is how
nearly every step was judged. Numbers that could not be measured were chosen by eye in this way, and the code calls them chosen.

`npm test` checks the parts that need no browser: the curve and its inverse, the sun's place, the shader programs, and three hundred
people let loose on the rocks, none of whom may get stuck.
