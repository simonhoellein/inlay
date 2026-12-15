# Printing

The Print tab exports PDFs on A4, US Letter or A3 with crop marks, fold marks and optional bleed (0 to 3 mm). Several covers share a sheet and get rotated when that fits better. Fonts are embedded.

To print covers from several albums together, add saved projects to the print job and pick the cover types and copies for each. They share sheets, so two CD labels from different albums fill one HERMA sheet.

## Real-size printing

Many printer drivers shrink a full page to fit their unprintable margins. CUPS does this by default (`print-scaling=auto`), and covers come out about 4 % small.

- Direct printing from the app avoids it. On Linux and macOS it sends the PDF with `lp -o print-scaling=none` and the paper size of the job.
- The **System print dialog** option and Windows use Chromium's print dialog instead. Check there that the scale is 100 %.
- When you print an exported PDF from another program, choose **Actual size** or **100 %**. "Fit to page" scales the covers down and they no longer fit the case.

To check the scale, open **Printer alignment and scale test** in the Print tab and click **Print ruler page**, or save it as a PDF and print that. The rulers and the 100 × 100 mm square must measure exactly. A printer with a wide border can still clip the edges of a full-bleed cover, but nothing is scaled.

## Label sheets

- A job that mixes covers and HERMA label sheets prints in two steps. First the plain pages, then the app asks you to load the label sheets.
- For a half-used HERMA sheet, set **Start at label** to 2 and the first label goes to the bottom position.
- To check the alignment before using label stock, open **Printer alignment and scale test** in the Print tab and print the outlines on plain paper. Hold the print against a label sheet in front of a window. If it is off, enter the shift in mm and test again. The shift applies to direct printing only. Exported PDFs stay exact.

## Paper and cutting

- A two-panel CD insert is 240 mm wide (more with your own sizes), so it never fits next to a tray card on A4 or Letter. A front-only insert (Layout tab) and a tray card share one A4 sheet. On A3 all covers fit on one sheet.
- 120 to 170 g/m² paper works well for inserts and J-cards. Tray cards fold more cleanly on 120 to 140 g/m².
- Cut along the crop marks. With bleed the background runs past the cut line, so a slightly off cut leaves no white edge.
- The dashed fold marks outside the cover show where to fold. Score the line with a blunt knife or an empty ballpoint pen before folding thick paper.

## Command-line export

The app can render saved projects to PDF without opening a window. Repeat `--export` to combine several projects in one PDF:

```sh
npm start -- --export a.cover.json --export b.cover.json --out covers.pdf --templates insert,tray,label --paper A4 --labels herma5115
```

An installed package takes the same options: `inlay --export a.cover.json --out covers.pdf`.

`--templates` (insert, tray, jcard, label), `--paper` (A4, Letter, A3) and `--labels` (herma5115 or plain) are optional. Without `--templates` each project exports the ticked covers of its own format (CD or tape). The other options default to the export settings stored in the first project.
