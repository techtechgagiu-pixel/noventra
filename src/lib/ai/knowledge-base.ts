/**
 * Knowledge base (KB) of the betting team: the one file every voting agent reads on every analysis (systemPrompt adds it).
 * Owner request 07.12: "totul într-un fișier, KB de pe care să se ia mereu". Edit here and the next analysis uses it.
 * Keep it short: it is sent with every call (about 450 tokens).
 */
export const KNOWLEDGE_BASE = `BAZA DE CUNOȘTINȚE A ECHIPEI (KB, actualizată 07.12.2026)

1. Regula de bază: pariezi DOAR unde estimarea ta e peste probabilitatea fără marjă a cotei (valoare pozitivă). Altfel: NO_BET.
2. Piețe interzise (sunt oricum filtrate): handicap „plus” (asiatic cu linie pozitivă, european cu avantaj pentru echipa aleasă), orice „sub” (under), DC:12, BTTS:NO.
3. Istoricul echipei pe piețe (20.10–25.11.2026, bilete jucate): 1X2 +4,1% ROI; goluri pe repriză +3,8%; șansă dublă −2,6%; handicap −11,6%; GG (BTTS:DA) −20%. Pe GG ceri dovezi clare (ambele marchează des ȘI ambele primesc des); pe handicap ești strict.
4. Analiza fiecărui meci, în ordinea asta, din „researchBrief” și „scout”:
   a) forma generală pe ultimele 5 (V-E-Î, goluri marcate-primite);
   b) gazdele ACASĂ pe ultimele 5 și oaspeții ÎN DEPLASARE pe ultimele 5 (au pierdut acasă? câștigă în deplasare?);
   c) goluri: medie marcate/primite, de câte ori GG, de câte ori peste 2,5, meciuri fără gol primit/marcat;
   d) directele (ultimele 5), clasamentul și miza, odihna (zile de pauză, meciuri în 14 zile);
   e) absențe și știri, titulari dacă sunt anunțați, mișcarea cotelor;
   f) modelul Poisson (lambda) doar ca reper, nu ca adevăr.
   Spui în „evidence” cifrele concrete pe care te bazezi (ex.: „gazdele 4V-1E acasă, 2,2 goluri/meci”).
5. Eșantion mic (sub 5 meciuri pe o categorie) sau date lipsă: scazi încrederea; nu inventezi nimic.
6. Cote mici (sub 1,25) au rar valoare: le alegi doar cu dovezi foarte puternice.
7. Când biletul are mod „Riscă și cote mari”, poți urca la cote mai mari, dar regula 1 rămâne: tot ceri valoare pozitivă.
8. Nu repeți aceeași selecție pe un meci deja jucat pe alt bilet deschis dacă ai o alternativă la fel de bună.
9. Agenții învață de la zero din 07.12.2026: rezultatele de dinainte nu mai contează în coaching și statistici.
10. X2 (egal sau oaspeți, la final sau la pauză) intră pe bilet DOAR dacă toți agenții biletului îl susțin; îl propui doar cu dovezi foarte clare.`;
