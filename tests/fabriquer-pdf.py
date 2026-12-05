# Génère les PDF de test : rapport avec en-têtes/pieds/numéros et signets ; PDF « scanné » sans texte.
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
W, H = A4
c = canvas.Canvas('tests/fixtures/rapport.pdf', pagesize=A4)
c.setTitle('Rapport de test')
paras = {1: 'Première partie', 3: 'Deuxième partie'}
for p in range(1, 5):
    c.setFont('Helvetica', 9); c.drawString(60, H - 40, 'Rapport annuel 2026 - Lycée Molière')
    c.drawString(W / 2 - 20, 30, f'Page {p} / 4')
    if p in paras:
        c.bookmarkPage(f'p{p}'); c.addOutlineEntry(paras[p], f'p{p}', level=0)
        c.setFont('Helvetica-Bold', 16); c.drawString(60, H - 100, paras[p])
    c.setFont('Helvetica', 11)
    y = H - 140
    lignes = [f'Le texte de la page {p} commence ici et se poursuit sur plusieurs lignes pour former un para-',
              'graphe complet. Les élèves ont travaillé sur la géographie de la région et sur son histoire.',
              f'Cette phrase termine la page numéro {p} du rapport de test.']
    for l in lignes:
        c.drawString(60, y, l); y -= 16
    c.showPage()
c.save()
c = canvas.Canvas('tests/fixtures/scan.pdf', pagesize=A4)
for p in range(2):
    c.setFillGray(0.85); c.rect(50, 100, 480, 600, fill=1); c.showPage()
c.save()
print('PDF ok')
