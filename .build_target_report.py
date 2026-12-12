from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, KeepTogether
from xml.sax.saxutils import escape

OUT = Path.cwd()
DOCX = OUT / 'large_company_prospect_research_and_pitches.docx'
PDF = OUT / 'large_company_prospect_research_and_pitches.pdf'

# Workforce figures and contact routes are taken from each organization's public pages.
# A scale signal is not proof that the company has a data-management problem.
P = [
('UNITED STATES','Walmart','Retail and ecommerce','Approximately 2.1 million associates worldwide in FY2025, including about 1.6 million in the US.','Walmart explicitly accepts technology and IT professional-services suppliers through a public supplier intake. That is an open route, not evidence of an active need.','Technology procurement, digital commerce operations, supplier onboarding','Supplier intake for technology and IT professional services','https://corporate.walmart.com/suppliers/apply-to-be-a-supplier/service-non-resale','Walmart FY2025 Annual Report','https://corporate.walmart.com/content/dam/corporate/documents/newsroom/2025/04/24/walmart-releases-2025-annual-report-and-proxy-statement/walmart-inc-2025-annual-report.pdf#page=13'),
('UNITED STATES','Amazon','Retail, ecommerce, cloud, logistics','More than 1.5 million full- and part-time employees in the 2025 Sustainability Report.','Its scale makes digital operations support plausible, but the public pages reviewed did not show an open enrollment path for new web/data-services vendors. Treat as a warm-introduction lead.','Regional technology procurement, web platform operations, business intelligence','Official corporate contact page; request routing to procurement or technology','https://www.aboutamazon.com/about-us/contact-us','Amazon 2025 Sustainability Report','https://sustainability.aboutamazon.com/2025-amazon-sustainability-report.pdf'),
('UNITED STATES','UPS','Logistics and delivery','Approximately 490,000 employees and services in more than 200 countries and territories.','UPS publishes supplier information and a procurement entry point. Scale supports a possible fit; it does not identify an active project.','IT supplier management, digital operations, procurement','UPS supplier information and procurement route','https://about.ups.com/us/en/our-company/suppliers.html','UPS company update','https://about.ups.com/us/en/newsroom/press-releases/financials/ups-releases-4q-2025-earnings-and-provides-2026-guidance.html'),
('UNITED STATES','Target','Retail and ecommerce','Approximately 415,000 full-time, part-time, and seasonal team members as of January 31, 2026; over 2,000 stores and 65+ supply-chain facilities.','Target has a supplier intake form for services and non-retail goods. This is a practical route for development services, not confirmation of demand.','Technology vendor management, ecommerce, supply-chain systems, master data','Supplier intake form for services or non-retail goods','https://corporate.target.com/sustainability-governance/people-thriving-team-communities/responsible-supply-chains/suppliers/supplier-intake-form','Target FY2025 Form 10-K','https://corporate.target.com/investors/annual/2025-annual-report/10-k-report/10-k-part-i/item-1-business'),
('UNITED STATES','The Home Depot','Home improvement retail and ecommerce','Approximately 470,100 associates in FY2024; large store and distribution networks in the US, Canada, and Mexico.','The public corporate contact page directs prospective service providers to its supplier/provider route.','Technology sourcing, ecommerce operations, supplier onboarding','Supplier and service-provider information','https://corporate.homedepot.com/page/contact-us','The Home Depot FY2024 company facts','https://corporate.homedepot.com/sites/default/files/2025-08/2025_Home%20Depot_Living_Our_Values.pdf#page=6'),
('UNITED STATES','Kroger','Grocery retail and distribution','Approximately 101,490 associates in Q3 2026, with 686 supermarkets and multi-department stores and 11 distribution centers.','Kroger uses Supplier Hub for prospects and has service-vendor requirements. This is a formal entry path and suggests vendor checks are important.','Technology procurement, store systems, ecommerce operations, supplier data','Supplier Hub prospect registration','https://www.thekrogerco.com/vendor-suppliers/supplier-hub/','Kroger investor overview','https://ir.kroger.com/overview/'),
('UNITED STATES','FedEx','Logistics and delivery','More than 500,000 people across 5,000 facilities worldwide in FY2025; about 375,000 US employees.','FedEx has a supplier registration portal covering services. The portal lists maintenance through December 14, 2026; check again after that date.','Sourcing professionals for IT, web platforms, data operations','FedEx Supplier Registration Portal, temporarily under maintenance','https://suppliers.sourcing.fedex.com/','FedEx FY2025 economic impact update','https://investors.fedex.com/news-and-events/investor-news/investor-news-details/2025/Report-Highlights-FedEx-Global-Economic-Impact-as-Company-Drives-Innovation/default.aspx'),
('UNITED KINGDOM','Tesco','Retail, grocery, ecommerce','More than 340,000 colleagues across the group in 2025/26.','Tesco announced a supplier data-sharing programme involving around 400 key suppliers in November 2026. This is a current digital/data initiative, not evidence of poor data quality. Tesco directs services for its operations through its supplier route.','Supplier technology, data-platform delivery, digital operations, procurement','Supplier and seller page; services for Tesco operations use Red Door','https://www.tescoplc.com/contacts/suppliers-sellers','Tesco 2025/26 results','https://www.tescoplc.com/preliminary-results-202526'),
('UNITED KINGDOM','Compass Group','Foodservice, hospitality, support services','More than 600,000 colleagues across 25+ countries in FY2026; local teams operate across its business units.','A region- or brand-level pilot is more realistic than a group-wide pitch. For the UK, Chartwells provides a public commercial/supplier support route.','Local digital operations, IT sourcing, foodservice platforms, supplier support','Chartwells commercial and supplier enquiry route for Compass UK','https://www.chartwells.co.uk/enquiries/','Compass Group company overview','https://www.compass-group.com/en/about'),
('UNITED KINGDOM','Mitie','Facilities management and business services','76,000 employees reported at March 31, 2025; Mitie describes itself as a technology-enabled UK facilities-management provider.','Mitie publicly invites prospective official suppliers to submit proposals. Its published workforce-data controls are evidence of an existing process, not unmanaged data.','Supplier onboarding, workforce technology, HR operations, digital delivery','Official supplier proposal route on Mitie Contact Us','https://www.mitie.com/contact-us/','Mitie Annual Report 2025','https://www.mitie.com/wp-content/uploads/2026/06/Sustainability-statement-Annual-Report-2025.pdf#page=23'),
('UNITED KINGDOM','Serco','Public services and outsourced operations','More than 50,000 colleagues across 20+ countries and 700+ contracts.','Serco has a formal supplier portal. Public-service contracts can have extensive assurance requirements; subcontracting to an approved prime may be more practical.','Digital delivery, contract operations, transformation, supplier onboarding','Serco supplier interest and portal','https://www.serco.com/suppliers','Serco official quick facts','https://www.serco.com/uk/media-and-news/serco-quick-facts'),
('UNITED KINGDOM','Whitbread','Hotels, restaurants, hospitality','Approximately 31,500 employees in the latest year-in-review material.','Whitbread publishes a direct supplier enquiries email, a practical route to ask about digital/data categories. No unmet need is confirmed publicly.','Supplier/procurement, digital guest experience, hotel operations systems','Supplier enquiries: supplier.info@whitbread.com','https://www.whitbread.co.uk/suppliers/','Whitbread year-in-review','https://www.whitbread.co.uk/investors/year-in-review/'),
('UNITED KINGDOM','Royal Mail Group','Postal, parcel, logistics','Around 130,000 employees and approximately 650 million daily data points through its technology network.','This indicates a mature technology environment. The procurement contact published is specifically for Royal Mail Property & Facilities Solutions; use it to ask for the correct group route, not as a guaranteed channel.','Technology procurement, data operations, digital transformation','Property & Facilities supplier prequalification: rmgprocurement@royalmail.com','https://www.royalmailpfs.com/procurement','Royal Mail technology and workforce information','https://careers.royalmailgroup.com/gb/en/technology'),
('UNITED KINGDOM','Staffline','Recruitment and workforce solutions','Its current careers page says it enables more than 35,000 people into work every day and supports a nationwide client-site network.','The new-business form invites enquiries from companies interested in working or partnering with Staffline. Ask to be routed to digital/procurement rather than implying it is seeking recruitment services.','Digital operations, recruitment technology, workforce reporting, procurement','New business enquiries / working or partnering with Staffline','https://www.staffline.co.uk/employers/contact-us','Staffline workforce and careers page','https://www.staffline.co.uk/job-seekers/about-us/careers'),
('UNITED ARAB EMIRATES','Emirates Group','Aviation, travel, logistics','124,927 employees reported on September 30, 2025, with active recruitment to support increased operations.','Emirates lists IT and telecommunications among supplier categories and has a public procurement portal. Registration allows consideration but does not guarantee a tender invitation.','Emirates Procurement and Supply Chain, IT procurement, workforce operations','EPIC procurement portal; SupplierRelation@emirates.com','https://www.theemiratesgroup.com/procurement','Emirates Group 2025/26 half-year update','https://www.theemiratesgroup.com/media-centre/emirates-group-hits-new-half-year-profit-record-for-2025-26/'),
('UNITED ARAB EMIRATES','DP World','Ports, logistics, supply chain','More than 121,000 employees globally and operations in 80+ countries.','A current UAE sourcing vacancy describes checking supplier data across Oracle, SharePoint, and trackers, including flagging missing or inconsistent information. This documents a workflow, not a systemic failure. Supplier e-sourcing is invitation-only and generally expects three years of business experience.','UAE strategic sourcing, vendor management, procurement technology','Vendor-management route; e-sourcing registration is invitation-only','https://www.dpworld.com/uae/-/media/project/dpwg/dpwg-tenant/mea/uae/media-files/publications/newmediafiles/supplier-handbook_rev09.pdf?rev=5e72e7c406464132958f33227b4db3f5','DP World supplier-data vacancy','https://www.dpworld.com/en/careers/vacancies/intern-strategic-sourcing-and-contracts-orc-req-28752'),
('UNITED ARAB EMIRATES','Transguard Group','Business services, facilities, workforce solutions','67,000 employees reported in FY2024/25 across workforce, facilities, aviation, security, and other services.','Transguard has a public supplier e-sourcing registration route. Pitch a specific web or data work package rather than general outsourcing.','Supplier management, group IT, workforce operations, HR technology','Transguard eSourcing supplier registration','https://transguardgroup.com/supplier-login/','Transguard Group FY2024/25 annual report','https://transguardgroup.com/wp-content/uploads/2025/05/Transguard-Group-Annual-Report-FY24-25.pdf#page=17'),
('UNITED ARAB EMIRATES','LuLu Retail','Retail, grocery, distribution','52,437 employees and 10,637 new hires reported in FY2025.','Large hiring and sourcing networks create a plausible fit for web and operational data support, but do not show unmanaged records. Corporate contact is public; ask for procurement/digital operations.','Retail technology, ecommerce, sourcing systems, master data, HR operations','Corporate office contact: contact@ae.lulumea.com','https://www.luluretail.com/contact-us','LuLu Retail FY2025 annual report','https://apigateway.adx.ae/adx/cdn/1.0/content/download/4789766#page=58'),
('UNITED ARAB EMIRATES','Majid Al Futtaim','Retail, malls, real estate, entertainment, finance','Approximately 41,000 people in 2024 sustainability reporting.','A public workforce-planning vacancy refers to requisitions, projections, and productivity indicators across countries. This signals active workforce-planning work, not that its data is unmanaged. Use a business-unit entry or ask the group contact to route to technology/procurement.','Workforce planning, HR technology, group technology procurement, retail operations','Official corporate contact; request group procurement or workforce technology','https://www.majidalfuttaim.com/en/contact-us','Majid Al Futtaim sustainability report','https://www.majidalfuttaim.com/docs/default-source/reports/maf-sus_pages_final074d8d1f929e43a8a6c0fca54dc64668.pdf#page=75'),
('UNITED ARAB EMIRATES','Dulsco Group','People solutions, environmental services, recruitment','More than 16,000 employees across several business lines.','Dulsco also publicly describes serving more than 3,500 clients. The group has a public corporate contact; ask to be routed to digital operations or procurement rather than treating its job-seeker contact as a sales lead.','Group technology, business systems, people-solutions operations, procurement','Corporate office: dulsco@dulsco.com','https://www.dulsco.com/contact-us','Dulsco Group official careers page','https://www.dulsco.com/careers/careers-main'),
('UNITED ARAB EMIRATES','Al-Futtaim Group','Automotive, retail, real estate, health, finance, education','More than 40,000 colleagues across a multi-sector regional portfolio.','Al-Futtaim uses a centralized SAP Ariba supplier process and publicly describes digital solutions and streamlined procurement. This is a concrete onboarding path.','Group Procurement, Ariba supplier onboarding, digital transformation, ecommerce operations','Supplier registration through SAP Ariba','https://www.alfuttaim.com/en/suppliers/','Al-Futtaim official company overview','https://www.alfuttaim.com/en/about-us/')
]

def hook(c):
    return c[4]

def pitch(c):
    name, h = c[1], c[4]
    greeting = 'Hello ' + name + ' team,'
    return greeting + ' ' + h + ' My team provides website development and maintenance, plus scoped data cleanup, validation, reconciliation, and reporting. Would a small paid pilot for one defined workflow be relevant? I can share a capability deck and follow your approved procurement, security, and data-access process. Could you point me to the right contact or service category?'

def add_link(paragraph, label, url):
    rid = paragraph.part.relate_to(url, 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink', is_external=True)
    h = OxmlElement('w:hyperlink'); h.set(qn('r:id'), rid)
    r = OxmlElement('w:r'); pr = OxmlElement('w:rPr')
    col = OxmlElement('w:color'); col.set(qn('w:val'), '0563C1'); pr.append(col)
    u = OxmlElement('w:u'); u.set(qn('w:val'), 'single'); pr.append(u)
    r.append(pr); t = OxmlElement('w:t'); t.text = label; r.append(t); h.append(r); paragraph._p.append(h)

def add_page_field(p):
    f = OxmlElement('w:fldSimple'); f.set(qn('w:instr'), 'PAGE'); p._p.append(f)

d = Document()
s = d.sections[0]
s.top_margin=Inches(.72); s.bottom_margin=Inches(.7); s.left_margin=Inches(.8); s.right_margin=Inches(.8)
for n in ('Normal','Title','Heading 1','Heading 2'):
    st=d.styles[n]; st.font.name='Times New Roman'; st._element.rPr.rFonts.set(qn('w:eastAsia'),'Times New Roman')
d.styles['Normal'].font.size=Pt(11); d.styles['Normal'].paragraph_format.line_spacing=1.08; d.styles['Normal'].paragraph_format.space_after=Pt(5)
d.styles['Title'].font.size=Pt(20); d.styles['Title'].font.bold=True; d.styles['Title'].font.color.rgb=RGBColor(31,55,83)
d.styles['Heading 1'].font.size=Pt(15); d.styles['Heading 1'].font.color.rgb=RGBColor(31,55,83)
d.styles['Heading 2'].font.size=Pt(12); d.styles['Heading 2'].font.color.rgb=RGBColor(36,83,110); d.styles['Heading 2'].paragraph_format.keep_with_next=True
for b in d.styles['Title'].element.xpath('./w:pPr/w:pBdr/w:bottom'): b.set(qn('w:val'),'nil')

p=d.add_paragraph(style='Title'); p.add_run('Large-Company Prospect Research and Outreach Pack')
p=d.add_paragraph(); p.add_run('21 companies across the United States, United Kingdom, and UAE. Live public-source snapshot: December 11, 2026.').italic=True
p=d.add_paragraph(); p.add_run('Purpose. ').bold=True; p.add_run('A practical sales prospect list for a development team offering website development and maintenance, data cleanup, validation, reconciliation, and reporting.')
p=d.add_paragraph(); p.add_run('Evidence boundary. ').bold=True; p.add_run('Official public sources establish workforce scale, current programmes, and supplier contact routes. They do not establish that a company is failing to manage data or has an active project. The pitches ask about a defined need rather than claiming a company has a problem.')
d.add_heading('How to use this list',level=1)
steps=[('Start with a focused offer. ','Offer one website work package and one data work package, such as CMS maintenance, performance fixes, duplicate checks, field normalization, missing-value review, or a recurring report.'),('Choose the right buyer. ','Address technology procurement, digital/ecommerce operations, master data or BI, workforce operations, or the relevant regional business unit. A customer-service inbox is not a buyer contact.'),('Prepare vendor evidence. ','Share a short capability deck, team structure, real portfolio samples, service geography, security practices, delivery process, and references you can substantiate. Never invent clients or results.'),('Offer a bounded pilot. ','Suggest one paid, fixed-scope pilot with deliverables, an acceptance checklist, a short timeline, and a clear decision point. Start with a non-sensitive or synthetic sample.'),('Protect access. ','Use company-approved accounts and tools, minimum required access, a written scope, and the customer’s security and data-processing process. Do not ask prospects to email CVs, employee records, credentials, or customer exports.')]
for a,b in steps:
    p=d.add_paragraph(); p.add_run(a).bold=True; p.add_run(b)
d.add_heading('Suggested first wave',level=1)
p=d.add_paragraph(); p.add_run('Prioritize Mitie, Staffline, Whitbread, Walmart, Emirates Group, Al-Futtaim Group, and Transguard Group. ').bold=True
p.add_run('Their public pages show a supplier, new-business, or procurement route. For Amazon, DP World, and other global suppliers, expect longer qualification cycles; use a warm introduction or subcontracting route where possible. Registration is not a contract or proof of demand.')
d.add_heading('Company profiles and forward-ready pitches',level=1)
last=''
for c in P:
    country,name,sector,scale,opportunity,buyers,route,url,evidence,eurl=c
    if country!=last: d.add_heading(country,level=1); last=country
    d.add_heading(name,level=2)
    p=d.add_paragraph(); p.add_run('Sector. ').bold=True; p.add_run(sector+'. '); p.add_run('Scale and fit. ').bold=True; p.add_run(scale+' '+opportunity)
    p=d.add_paragraph(); p.add_run('Best buyer roles. ').bold=True; p.add_run(buyers+'.')
    p=d.add_paragraph(); p.add_run('Public contact route. ').bold=True; p.add_run(route+'. '); p.add_run('Sources: '); add_link(p,evidence,eurl); p.add_run('; '); add_link(p,'official route',url)
    if name == 'Tesco':
        p.add_run('; '); add_link(p,'supplier data programme','https://www.tescoplc.com/tesco-aims-to-accelerate-supplier-decarbonisation-across-uk-and-ireland-with-openclimat-partnership')
    if name == 'DP World':
        p.add_run('; '); add_link(p,'121,000+ workforce source','https://www.dpworld.com/en/news/releases/uae/dp-world-to-showcase-exciting-career')
    if name == 'Majid Al Futtaim':
        p.add_run('; '); add_link(p,'workforce-planning vacancy','https://careers.majidalfuttaim.com/global/en/job/22844/Senior-Manager-Workforce-Planning-Organization-Effectiveness')
    if name == 'Dulsco Group':
        p.add_run('; '); add_link(p,'client scale','https://www.dulsco.com/what-we-do')
    p=d.add_paragraph(); p.add_run('Forward-ready message. ').bold=True; p.add_run('Subject: Scoped website and data operations pilot.\n'); p.add_run(pitch(c))
    p.paragraph_format.keep_together=True

d.add_heading('Qualification reminders',level=1)
for text in ['Large companies often buy through procurement portals, tenders, approved supplier lists, or existing prime contractors. Some routes are limited to existing vendors or invitation-only.','Before supporting personal or workforce data, be ready to explain where the team will work, how access is granted and revoked, how files are protected, how incidents are handled, and when client data is returned or deleted. Let the company define its required controls.','Public email addresses and forms may not reach a buyer. Ask for the right business owner, keep the initial note short, and respect opt-outs.','Workforce counts follow each company’s reporting scope and period; some include seasonal staff or managed workers. Treat them as scale indicators, not perfectly comparable headcounts.']:
    d.add_paragraph(text)
f=s.footer.paragraphs[0]; f.alignment=WD_ALIGN_PARAGRAPH.CENTER; f.add_run('Large-company prospect research  |  Page '); add_page_field(f)
d.core_properties.title='Large-Company Prospect Research and Outreach Pack'; d.core_properties.subject='Public company research and tailored web/data services pitches'; d.core_properties.author='OpenAI'
d.save(DOCX)

# Create a matching PDF with clickable citations and route links.
ss=getSampleStyleSheet()
title=ParagraphStyle('t',parent=ss['Title'],fontName='Times-Bold',fontSize=19,leading=23,textColor=colors.HexColor('#1F3753'),alignment=0,spaceAfter=8)
sub=ParagraphStyle('s',parent=ss['Normal'],fontName='Times-Italic',fontSize=10,leading=14,textColor=colors.HexColor('#555555'),spaceAfter=12)
h1=ParagraphStyle('h1x',parent=ss['Heading1'],fontName='Times-Bold',fontSize=15,leading=18,textColor=colors.HexColor('#1F3753'),spaceBefore=10,spaceAfter=6,keepWithNext=True)
h2=ParagraphStyle('h2x',parent=ss['Heading2'],fontName='Times-Bold',fontSize=12,leading=15,textColor=colors.HexColor('#24536E'),spaceBefore=7,spaceAfter=4,keepWithNext=True)
body=ParagraphStyle('bx',parent=ss['BodyText'],fontName='Times-Roman',fontSize=10.3,leading=13.6,spaceAfter=5,allowWidows=0,allowOrphans=0)
pitchstyle=ParagraphStyle('px',parent=body,leftIndent=12,rightIndent=6,borderColor=colors.HexColor('#D7E0EA'),borderWidth=.5,borderPadding=6,spaceBefore=1,spaceAfter=8)
story=[Paragraph('Large-Company Prospect Research and Outreach Pack',title),Paragraph('21 companies across the United States, United Kingdom, and UAE. Live public-source snapshot: December 11, 2026.',sub),Paragraph('<b>Purpose.</b> A practical sales prospect list for a development team offering website development and maintenance, data cleanup, validation, reconciliation, and reporting.',body),Paragraph('<b>Evidence boundary.</b> Official public sources establish workforce scale, current programmes, and supplier contact routes. They do not establish that a company is failing to manage data or has an active project. The pitches ask about a defined need rather than claiming a company has a problem.',body),Paragraph('How to use this list',h1)]
for a,b in steps: story.append(Paragraph('<b>'+escape(a)+'</b>'+escape(b),body))
story += [Paragraph('Suggested first wave',h1),Paragraph('<b>Prioritize Mitie, Staffline, Whitbread, Walmart, Emirates Group, Al-Futtaim Group, and Transguard Group.</b> Their public pages show a supplier, new-business, or procurement route. For Amazon, DP World, and other global suppliers, expect longer qualification cycles; use a warm introduction or subcontracting route where possible. Registration is not a contract or proof of demand.',body),Paragraph('Company profiles and forward-ready pitches',h1)]
last=''
for c in P:
    country,name,sector,scale,opportunity,buyers,route,url,evidence,eurl=c
    if country!=last: story.append(Paragraph(escape(country),h1)); last=country
    story.append(Paragraph(escape(name),h2))
    story.append(Paragraph('<b>Sector.</b> '+escape(sector)+'. <b>Scale and fit.</b> '+escape(scale+' '+opportunity),body))
    story.append(Paragraph('<b>Best buyer roles.</b> '+escape(buyers)+'.',body))
    l1='<link href="'+escape(eurl,{'"':'&quot;'})+'" color="#0563C1">'+escape(evidence)+'</link>'
    l2='<link href="'+escape(url,{'"':'&quot;'})+'" color="#0563C1">official route</link>'
    extras=''
    if name == 'Tesco': extras+='; <link href="https://www.tescoplc.com/tesco-aims-to-accelerate-supplier-decarbonisation-across-uk-and-ireland-with-openclimat-partnership" color="#0563C1">supplier data programme</link>'
    if name == 'DP World': extras+='; <link href="https://www.dpworld.com/en/news/releases/uae/dp-world-to-showcase-exciting-career" color="#0563C1">121,000+ workforce source</link>'
    if name == 'Majid Al Futtaim': extras+='; <link href="https://careers.majidalfuttaim.com/global/en/job/22844/Senior-Manager-Workforce-Planning-Organization-Effectiveness" color="#0563C1">workforce-planning vacancy</link>'
    if name == 'Dulsco Group': extras+='; <link href="https://www.dulsco.com/what-we-do" color="#0563C1">client scale</link>'
    story.append(Paragraph('<b>Public contact route.</b> '+escape(route)+'. Sources: '+l1+'; '+l2+extras+'.',body))
    msg='Subject: Scoped website and data operations pilot.<br/>'+escape(pitch(c))
    pitch_para=Paragraph('<b>Forward-ready message.</b><br/>'+msg,pitchstyle)
    story.append(KeepTogether([pitch_para]))
story.append(Paragraph('Qualification reminders',h1))
for text in ['Large companies often buy through procurement portals, tenders, approved supplier lists, or existing prime contractors. Some routes are limited to existing vendors or invitation-only.','Before supporting personal or workforce data, be ready to explain where the team will work, how access is granted and revoked, how files are protected, how incidents are handled, and when client data is returned or deleted. Let the company define its required controls.','Public email addresses and forms may not reach a buyer. Ask for the right business owner, keep the initial note short, and respect opt-outs.','Workforce counts follow each company’s reporting scope and period; some include seasonal staff or managed workers. Treat them as scale indicators, not perfectly comparable headcounts.']:
    story.append(Paragraph(escape(text),body))
def footer(canvas,doc):
    canvas.saveState(); canvas.setFont('Times-Roman',9); canvas.setFillColor(colors.HexColor('#666666')); canvas.drawCentredString(letter[0]/2,.36*inch,'Large-company prospect research  |  Page %s'%doc.page); canvas.restoreState()
SimpleDocTemplate(str(PDF),pagesize=letter,rightMargin=.76*inch,leftMargin=.76*inch,topMargin=.68*inch,bottomMargin=.62*inch,title='Large-Company Prospect Research and Outreach Pack',author='OpenAI').build(story,onFirstPage=footer,onLaterPages=footer)
print(DOCX)
print(PDF)
