# Nitnem scripture provenance and editorial review

## Japji Sahib candidate

The GitHub repository is public. The unapproved UTF-8 snapshot stays in the private review workspace. Reproduce it locally with the existing Git and Node.js tools:

```sh
git clone https://github.com/shabados/database.git shabados-database
node scripts/import-japji.cjs ./shabados-database ./japji-review-v1.json
```

- Edition `japji-shabad-os-918c1d4-v1`, Baani ID 2. Author traditionally identified as Guru Nanak Dev Ji. Source edition spans Angs 1–8.
- Source is the [Shabad OS Japji Sahib manifest](https://github.com/shabados/database/blob/918c1d42d02e385e7ed48ef44994c75a2cb50293/collections/banis/JAPJ.toml) at revision `918c1d42d02e385e7ed48ef44994c75a2cb50293`. The [publisher's scripture data notice](https://github.com/shabados/database#--gurbani-and-panthic-compositions) identifies its scriptural factual compilation as public domain and calls for preservation of the work. This is the scripture data notice, distinct from the code licence.
- Shabad OS is maintained independently and calls out its [SSA2 print witness](https://github.com/shabados/database/blob/918c1d42d02e385e7ed48ef44994c75a2cb50293/collections/assets/SSA2.toml) as the SGPC *Shabadaarth*, 2009–2012. The data carries modern Shabad OS editorial pause marks. The candidate attributes Shabad OS, requires no institutional service, and carries no institutional recommendation. Its print lineage remains disclosed.
- The generated static UTF-8 file contains only the ordered `SSA2` primary text records, their Shabad OS identifiers, and Ang numbers. Each manifest ID points to `collections/lines/<first character>/<first two characters>/<ID>.toml`. Compare the parsed TOML `data` string and `page` number to the matching JSON `text` and `ang`. The import preserves each string's Unicode code points, all punctuation, spaces and line order. It includes no translations, transliterations, commentaries, scans or OCR-derived text.
- The digital manifest has one group. Reading navigation groups its first four lines as the opening, divides the next lines at numbered danda markers 1–38, and displays the final seven as the closing Salok. Source text and line boundaries are retained. Pad Chhed displays the recorded strings. Larivaar removes ASCII word spaces for display only, keeping every other character and the same line boundaries. It represents this edition in continuous script.
- Candidate fingerprint is `e3c85d864a0d82a6d653925f85697235e821d88e73c2b457fee333ce5a6685dc`. The hash covers the UTF-8 output of `JSON.stringify(edition)`, which binds the whole edition including its citation, the exact text and the navigation boundaries. The checks cover 385 unique ordered lines, 40 sections, numbered pauris 1–38, and Angs 1–8.

## Historical comparison

- The [Cornell scan of Ernest Trumpp's 1877 *The Ādi-Granth*](https://archive.org/details/cu31924023913217) gives an independent Gurmukhi witness on printed pp. 709–715, PDF pages 865–871. The pages were visually checked for the opening, title, pauri sequence 1–38, and final Salok. The historical edition prints several danda numbers as a single danda followed by the numeral, while the digital edition often encloses numerals in double dandas. The edition also has spelling, spacing and pause-mark differences. These were left intact in their respective witnesses.
- [Max Arthur Macauliffe's 1909 *The Sikh Religion*, volume I, Japji](https://en.wikisource.org/wiki/The_Sikh_Religion/Volume_1/Japji) provides an independent structural cross-check for opening, 38 pauris and closing Salok. Its English text cannot validate Gurmukhi code points.
- This is a structural and representative textual cross-check. A qualified Gurmukhi editor still needs to proof the entire candidate against the selected witness and review differences against the historical edition.

## Alternatives and remaining compositions

| Composition | Source to investigate | Gate |
| --- | --- | --- |
| Japji Sahib | 1877 Trumpp Gurmukhi appendix | Strong independent historical witness. A complete human-verified transcription would be required for this to become a separate reader edition. |
| Jaap Sahib | Historical Dasam Granth manuscripts and the 1914 Nitnem Gutka | Identify the exact recitation range, choose one witness, and verify transcription and reuse terms. |
| Tav-Prasad Savaiye | Historical Dasam Granth witnesses of Akal Ustat and the 1914 Nitnem Gutka | Confirm the intended Savaiye and their exact start and end. |
| Benti Chaupai Sahib | Historical Dasam Granth witnesses and the 1914 Nitnem Gutka | Identify the precise recension and closing boundaries. |
| Anand Sahib | Historical Sri Guru Granth Sahib or a dated Gutka | An editor must distinguish full Anand Sahib from the shorter liturgical selection. |
| Rehras Sahib | Dated historical Gutka and individual Sri Guru Granth Sahib witnesses | Confirm the whole sequence for the chosen edition and permissions for each included section. |
| Kirtan Sohila | Historical Sri Guru Granth Sahib or a dated Gutka | Verify all hymn boundaries and the selected text. |

The [National Army Museum's 1914 Gutka catalogue record](https://collection.nam.ac.uk/detail.php?acc=1980-08-22--1) identifies a historical artifact. Its complete page coverage and terms for reproducing the images or extracting the text have yet to be verified. The [Dasam Granth scholarly study](https://fileserver-az.core.ac.uk/download/17346370.pdf) documents recension differences for Rehras and Chaupai. For modern alternatives, the [SikhNet-hosted PDF catalogued on Commons](https://commons.wikimedia.org/wiki/File:Guru_Granth_Sahib_Ji.pdf) credits Kulbir Singh Thind in its PDF metadata. His [publisher notice](https://www.gurbanifiles.net/) requires his express written permission in advance for online reuse of his files, including equivalent copies elsewhere. A Commons public-domain tag by itself does not settle rights in that digital edition. The exact grant needed would cover storing and publicly displaying the Gurmukhi-only Unicode transcription of a specified edition, including its use in both reader script modes. Obtain separate clearance for any modern translation, typesetting, or images used. The Nitnem route uses external reading portals as links. It makes no BaniDB scripture requests. None of these alternative materials is shipped.

## Approval procedure

1. A human editor with Gurmukhi expertise reviews the exact version and fingerprint against the pinned digital source and the historical witness. Record findings on the opening, each pauri, the Salok, spellings, pauses, and boundaries. Resolve disputed readings with the editor or leave the edition pending.
2. Record the edition-specific permission evidence, reviewer, review date and stable review reference in the release PR. After approval, commit the approved JSON in the server-only scripture directory, import it into the candidate list, and add an entry in `lib/nitnem-scripture/approved.ts` under `2:japji-shabad-os-918c1d4-v1` with the documented SHA-256 and signed-off review details. The registry and candidate list are deliberately empty in this public PR. A new edition or any changes to a versioned record require a new fingerprint and human approval. Removing an approval withdraws that edition on the next approved rollout.
3. Set `NITNEM_TEST_EDITION` to the locally generated file and run `node tests/nitnem-native-reader.cjs` to verify the static candidate. To test UI locally against a running build, set `NITNEM_TEST_URL` to its loopback origin and use a locally available Playwright installation. `NITNEM_TEST_APPROVED=1` changes the browser test's assertions only. It cannot enable any edition. For a local reader demonstration, use a temporary candidate import and matching approval in a private checkout, then remove both before pushing.
4. Review the application PR and any deployment separately. Scripture without an approval and matching fingerprint is excluded from the public route response, even if the legacy environment flag is set. The fallback supplies a reading link and hides script and layout controls. Playback links and reading history keep their existing behaviour.
