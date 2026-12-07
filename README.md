# CHALLENGER App: README

Is README me wo sab hai jo naye `index.html` me badla hai aur use kaise chalana hai.

## Upload kaise karein

- Sirf `index.html` upload karo. Purani `index.html` ki jagah ye nayi rakho.
- `index1.html` purana backup hai, use upload mat karna.

## Kya badla

### 1. Space Academy wapas
- Navigation me "Space" button phir dikhta hai.
- Tabs: Academy, Test Arena, Missions, Doubts, Challengers AI, Admin.
- Progress wale hisse hide hain: **Analytics tab** aur **Mission progress card**.
- Dobara dikhana ho to `<style id="ch-no-progress">` wala block hata do.

### 2. Study Planner hata diya
- Exam countdown, Aaj ka plan aur Score calculator ka code aur styling dono hata diye.
- Study Tools ka code pehle se file me nahi tha.

### 3. Admin Studio me PYQ
- Studio → Resources → chips: **Notes | PYQ | E-Books | Video Lectures**.
- PYQ me link daalne par file `PYQ` type se save hoti hai aur student ke PYQ tab me dikhti hai.
- Notes list me ab PYQ nahi aati.

### 4. Upload ke baad auto-verify
"Add all" dabane ke baad har file ko student jaise check kiya jaata hai (bina admin login ke).

| Type | Kya check hota hai |
|---|---|
| Drive file | file milti hai, khali nahi hai, "Anyone with the link" share hai, PDF download ho sakta hai |
| YouTube | video hata hua, private ya embed band to nahi |

- Jo file nahi khulti, wo app se apne aap hat jaati hai. Naam aur wajah Resources page ke top par dikhti hai.
- Check na ho paye (net, timeout, Drive key nahi) to file **rakhi jaati hai** aur message me bataya jaata hai.
- Sirf isi upload ki files hatti hain, purani nahi.

### 5. List tools (Resources → "Saved" card)

| Button | Kaam |
|---|---|
| 🔎 Check files | khuli hui list ki pehli 300 files check karta hai, kharab ko "Remove these" se hata sakte ho |
| 📑 Find duplicates | same file do baar add ho to extra copy dhundhta hai, sabse purani rakhta hai |
| ⬇ CSV backup | list ko CSV file me download karta hai |

Ye teeno sirf us chip par chalte hain jo abhi khula hai.

## Zaroori setup

- **Drive key:** Studio → Settings me Drive API key (ya Private/proxy mode) set honi chahiye. Iske bina verify "check nahi ho paya" bolega aur kuch delete nahi karega.
- **File share:** Drive files "Anyone with the link" par share honi chahiye.
- **Admin login:** Studio ke saare kaam ke liye admin login zaroori hai.

## Testing aur seemayein

- Mock Supabase/Drive ke saath test hua: PYQ add, auto-verify aur hatana, duplicate finder, CSV export. Koi error nahi aaya.
- Asli Supabase, asli Drive key aur asli phone par test nahi hua.
- YouTube check browser CORS par depend karta hai. Na chale to "check nahi ho paya" dikhega aur video rakhi jaayegi.
- Student side ka "file nahi khul rahi" report button abhi nahi hai. Uske liye database me nayi table chahiye.

## Kuch kharab ho to

- Pehle Studio me **CSV backup** le lo.
- Space ya progress ka dikhna badalna ho to `ch-no-progress` style block dekho.
- Studio ka code `<script id="ch-studio-js">` me hai.
