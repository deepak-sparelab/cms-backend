-- SpareLab homepage. Run after node db/migrate.js. UTF-8, PostgreSQL.
-- Publishes only the bundled seed. Keeps edited drafts and prior versions.
DO $seed$
DECLARE
  payload constant jsonb := $home${
  "schemaVersion": 1,
  "seo": {
    "title": "SpareLab | Automotive procurement, connected",
    "description": "A trusted automotive procurement network connecting vehicle owners, workshops, and verified parts suppliers."
  },
  "sections": [],
  "landing": {
    "categories": {
      "categories": [
        {
          "title": "Engine Parts",
          "count": "34,120 items",
          "icon": "Cog",
          "href": "#featured"
        },
        {
          "title": "Braking Systems",
          "count": "18,490 items",
          "icon": "Disc3",
          "href": "#featured"
        },
        {
          "title": "Suspension & Steering",
          "count": "22,300 items",
          "icon": "SlidersHorizontal",
          "href": "#featured"
        },
        {
          "title": "Tyres & Wheels",
          "count": "14,800 items",
          "icon": "CircleDot",
          "href": "#featured"
        },
        {
          "title": "Lubricants & Fluids",
          "count": "8,900 items",
          "icon": "Droplets",
          "href": "#featured"
        },
        {
          "title": "Electrical & Sensors",
          "count": "27,150 items",
          "icon": "BatteryCharging",
          "href": "#featured"
        },
        {
          "title": "Filters & Intake",
          "count": "12,600 items",
          "icon": "Funnel",
          "href": "#featured"
        },
        {
          "title": "Lighting & Bulbs",
          "count": "15,400 items",
          "icon": "Lightbulb",
          "href": "#featured"
        },
        {
          "title": "Body & Panels",
          "count": "19,800 items",
          "icon": "Car",
          "href": "#featured"
        },
        {
          "title": "Interior & Trims",
          "count": "10,240 items",
          "icon": "Armchair",
          "href": "#featured"
        }
      ],
      "eyebrow": "Catalog architecture",
      "title": "Core automotive categories",
      "description": "Blueprinted OEM/OES components organized across 10 specialized functional domains."
    },
    "footer": {
      "vendorLabel": "For suppliers & distributors",
      "vendorTitle": "Your inventory deserves",
      "vendorHighlight": "a better marketplace.",
      "contactPrompt": "Prefer to talk first?",
      "brandBadge": "Genuine OE-first sourcing",
      "signoff": "Built around your vehicle",
      "emailHref": "mailto:hello@sparelab.co.in?subject=Vendor%20onboarding%20on%20Sparelab",
      "email": "hello@sparelab.co.in",
      "registrationHref": "https://dev.sparelab.co.in/register?type=vendor",
      "onboardingTitle": "Become a Sparelab vendor",
      "vendorIntro": "Connect your genuine parts inventory with serious workshops, garages, and fleets — through one trusted, professionally managed channel.",
      "brandDescription": "Sparelab sources genuine OE parts first from verified, authorised vendors, with fitment checked and every quote clearly classified.",
      "copyright": "© 2026 SpareLab Technologies. All rights reserved. · Automotive B2B Network",
      "benefits": [
        "Qualified buyers ready to purchase",
        "One simple inventory upload",
        "Verified payment before dispatch",
        "Sparelab manages the relationship",
        "Detailed VIN and fitment requests",
        "A badge that distinguishes genuine stock"
      ],
      "onboarding": [
        {
          "title": "Share your business",
          "description": "Tell us your brands and inventory"
        },
        {
          "title": "Complete verification",
          "description": "GST, authorisations, and references"
        },
        {
          "title": "Go live",
          "description": "Upload stock and receive qualified RFQs"
        }
      ],
      "columns": [
        {
          "title": "Product",
          "links": [
            {
              "href": "#featured",
              "label": "OEM Catalogue"
            },
            {
              "href": "#services",
              "label": "VIN Match Engine"
            },
            {
              "href": "#workflow",
              "label": "Real-Time Tracking"
            },
            {
              "href": "#services",
              "label": "B2B Integrations"
            }
          ]
        },
        {
          "title": "Solutions",
          "links": [
            {
              "href": "#featured",
              "label": "OEM Catalogue"
            },
            {
              "href": "#vendors",
              "label": "Distributor Network"
            },
            {
              "href": "#workflow",
              "label": "Procurement Hubs"
            },
            {
              "href": "#about",
              "label": "About OE-first Sourcing"
            }
          ]
        },
        {
          "title": "Company",
          "links": [
            {
              "href": "#about",
              "label": "About Sparelab"
            },
            {
              "href": "#footer",
              "label": "Careers"
            },
            {
              "href": "#footer",
              "label": "Press & Media"
            },
            {
              "href": "#footer",
              "label": "Contact Sales"
            }
          ]
        },
        {
          "title": "Resources",
          "links": [
            {
              "href": "#workflow",
              "label": "How it works"
            },
            {
              "href": "#services",
              "label": "Parts catalogue"
            },
            {
              "href": "#footer",
              "label": "Help centre"
            },
            {
              "href": "#footer",
              "label": "Trust & Safety"
            }
          ]
        }
      ],
      "legalLinks": [
        {
          "href": "#footer",
          "label": "Privacy"
        },
        {
          "href": "#footer",
          "label": "Terms"
        },
        {
          "href": "#footer",
          "label": "Compliance"
        },
        {
          "href": "#footer",
          "label": "Security"
        }
      ],
      "verified": "Sourced through verified suppliers",
      "secure": "Secure procurement, protected data",
      "quality": "ISO 9001 aligned quality processes"
    },
    "hero": {
      "eyebrow": "Genuine OE parts first",
      "certification": "ISO 9001 sourced",
      "title": "Everything your vehicle needs.",
      "highlight": "Connected around you.",
      "description": "Tell us your vehicle and what you need. Sparelab sources genuine OE parts first from verified, authorised vendors, with fitment checked against your exact trim and every quote clearly classified.",
      "servicesLabel": "Explore Services",
      "garageLabel": "Find a Garage",
      "benefits": [
        {
          "icon": "ShieldCheck",
          "title": "Private & Protected",
          "detail": "Anonymized B2B bids"
        },
        {
          "icon": "Zap",
          "title": "Local Ecosystem",
          "detail": "Sub-4hr dispatch"
        },
        {
          "icon": "CheckCircle2",
          "title": "Vehicle-First Match",
          "detail": "100% VIN guarantee"
        }
      ]
    },
    "navigation": {
      "links": [
        {
          "href": "#services",
          "label": "Products & Services"
        },
        {
          "href": "#workflow",
          "label": "How It Works"
        },
        {
          "href": "#vendors",
          "label": "For Vendors"
        }
      ],
      "label": "Main navigation",
      "closeMenu": "Close menu",
      "openMenu": "Open menu",
      "signIn": "Sign In",
      "getStarted": "Get Started"
    },
    "network": {
      "stats": [
        {
          "value": 120,
          "suffix": "+",
          "title": "Verified Vendors",
          "description": "Direct Tier-1 & authorised suppliers"
        },
        {
          "value": 24,
          "suffix": "",
          "title": "Cities Served",
          "description": "Expanding across major metro hubs"
        },
        {
          "value": 15000,
          "suffix": "+",
          "title": "Parts in Catalogue",
          "description": "Verified with 100% VIN fitment guarantee"
        },
        {
          "value": 98,
          "suffix": "%",
          "title": "On-Time Fulfilment",
          "description": "Sub-4 hour bay arrival rate"
        }
      ],
      "brands": [
        {
          "name": "Maruti Suzuki",
          "icon": "siSuzuki"
        },
        {
          "name": "Tata Motors",
          "icon": "siTata"
        },
        {
          "name": "Mahindra",
          "icon": "siMahindra"
        },
        {
          "name": "Toyota",
          "icon": "siToyota"
        },
        {
          "name": "Hyundai",
          "icon": "siHyundai"
        },
        {
          "name": "Volkswagen",
          "icon": "siVolkswagen"
        },
        {
          "name": "Honda",
          "icon": "siHonda"
        },
        {
          "name": "Kia",
          "icon": "siKia"
        },
        {
          "name": "Škoda",
          "icon": "siSkoda"
        },
        {
          "name": "Renault",
          "icon": "siRenault"
        },
        {
          "name": "MG",
          "icon": "siMg"
        },
        {
          "name": "BMW",
          "icon": "siBmw"
        }
      ],
      "statsLabel": "Sparelab network at a glance",
      "brandsLabel": "Supported automotive brands",
      "brandListLabel": "Supported vehicle brands",
      "brandHeadline": "Supported vehicle brands & OEM networks",
      "fitment": "100% VIN fitment across 45,000+ models"
    },
    "oe-promise": {
      "eyebrow": "About Sparelab",
      "title": "OE first",
      "titleSuffix": ", always.",
      "subtitle": "The part your vehicle left the factory with.",
      "description": "Every vehicle is built with Original Equipment - parts engineered for that exact model. The aftermarket is a maze of look-alikes, and the wrong part costs you twice: once to buy it, and again when it fails. Sparelab exists so you never have to gamble. We source",
      "emphasis": "Genuine OE parts first",
      "descriptionSuffix": ", from authorised, verified vendors, and we tell you exactly what you're getting - OE, OEM or OES - on every quote.",
      "points": [
        "Classification declared on every quote",
        "Verified, authorised vendors only",
        "Fitment checked against your exact trim"
      ]
    },
    "products": {
      "products": [
        {
          "title": "Brembo 256mm Ventilated Front Disc",
          "partName": "Front brake disc",
          "price": "₹3,450",
          "part": "09.7011.14",
          "type": "OE",
          "brand": "BREMBO",
          "warranty": "6 mo warranty",
          "cheaperName": "Valeo aftermarket",
          "cheaperPrice": "₹2,890",
          "savings": "₹560",
          "image": "/products/brake-disc.png",
          "webpImage": "/products/brake-disc.webp",
          "compatibleVehicles": "VW Polo, Vento, Skoda Rapid",
          "fitmentDetails": "1.2 TSI / 1.6 MPI"
        },
        {
          "title": "Monroe Front Gas Strut Damper",
          "partName": "Front gas strut",
          "price": "₹4,890",
          "part": "G8164-MN",
          "type": "OEM",
          "brand": "MONROE",
          "warranty": "12 mo warranty",
          "cheaperName": "Gabriel aftermarket",
          "cheaperPrice": "₹3,990",
          "savings": "₹900",
          "image": "/products/front-struts.png",
          "webpImage": "/products/front-struts.webp",
          "compatibleVehicles": "Hyundai Creta, Kia Seltos",
          "fitmentDetails": "2019–2024"
        },
        {
          "title": "Bosch Common Rail Injector",
          "partName": "Common rail injector",
          "price": "₹8,950",
          "part": "0445110-CR",
          "type": "OES",
          "brand": "BOSCH",
          "warranty": "12 mo warranty",
          "cheaperName": "Delphi aftermarket",
          "cheaperPrice": "₹7,850",
          "savings": "₹1,100",
          "image": "/products/common-rail-injector.png",
          "webpImage": "/products/common-rail-injector.webp",
          "compatibleVehicles": "Tata Nexon 1.5 Revotorq Diesel, Altroz"
        },
        {
          "title": "Gates PowerGrip Timing Kit + Pump",
          "partName": "Timing kit",
          "price": "₹5,120",
          "part": "KP15669XS",
          "type": "OE",
          "brand": "GATES",
          "warranty": "6 mo warranty",
          "cheaperName": "INA aftermarket",
          "cheaperPrice": "₹4,240",
          "savings": "₹880",
          "image": "/products/timing-kit.png",
          "webpImage": "/products/timing-kit.webp",
          "compatibleVehicles": "Maruti Suzuki Swift, Baleno, Dzire",
          "fitmentDetails": "K-Series"
        }
      ],
      "eyebrow": "Verified inventory",
      "title": "OE first.",
      "highlight": "Alternatives identified.",
      "description": "OE is our first choice. Any OEM or OES alternative is clearly identified on your quote.",
      "catalogLabel": "View all 180,000+ parts",
      "stockLabel": "In stock · same day",
      "partNumberLabel": "Part no",
      "fitLabel": "Fits",
      "leadTimeLabel": "Lead time",
      "leadTime": "Same day",
      "quantityLabel": "Quantity",
      "addedLabel": "Added to order",
      "removeLabel": "· tap to remove",
      "addLabel": "Add to order",
      "previousLabel": "Previous products",
      "nextLabel": "Next products",
      "slidesLabel": "Product slides",
      "eachLabel": "each",
      "savingsLabel": "Cheaper option · save",
      "decreaseQuantity": "Decrease {part} quantity",
      "increaseQuantity": "Increase {part} quantity",
      "quantityOutput": "{part} quantity",
      "slideLabel": "Go to product {number} of {total}"
    },
    "search": {
      "searchTabs": [
        {
          "id": "part",
          "label": "Part Name / OEM Number",
          "placeholder": "#6R0615301 Ventilated Front Brake Disc"
        },
        {
          "id": "vin",
          "label": "VIN / Reg Chassis",
          "placeholder": "Enter VIN or registration chassis number"
        },
        {
          "id": "vehicle",
          "label": "Make / Model / Year",
          "placeholder": "e.g. Volkswagen Polo GT · 2018"
        }
      ],
      "quickFilters": [
        "Brake Systems",
        "Suspension & Struts",
        "Electrical",
        "Transmission",
        "Lubricants"
      ],
      "emptyMessage": "Enter a part, VIN, or vehicle to search the network.",
      "submitLabel": "Search Network",
      "filtersLabel": "Quick filters:",
      "requestLabel": "Request custom / unlisted part",
      "tabListLabel": "Search type",
      "inputLabel": "Search parts network",
      "clearLabel": "Clear search",
      "resultsMessage": "Showing verified matches for “{query}”"
    },
    "site": {
      "metadata": {
        "title": "SpareLab | Automotive procurement, connected",
        "description": "A trusted automotive procurement network connecting vehicle owners, workshops, and verified parts suppliers."
      },
      "telemetryHeading": {
        "eyebrow": "Enterprise telemetry",
        "title": "Unified communication & live tracking",
        "description": "Operational tools designed for real-time buyer-supplier coordination and quality-audited delivery."
      },
      "pageLoading": "Loading SpareLab",
      "vehicleLoading": "Loading vehicle preview",
      "telemetryLoading": "Loading communication and tracking",
      "homeLabel": "SpareLab home",
      "brandName": "Spare",
      "brandSuffix": "Lab",
      "tagline": "Automotive procurement platform",
      "vehicleUnavailable": "Vehicle preview unavailable",
      "backToTop": "Back to top",
      "scrollProgress": "Page scroll progress",
      "themeLabels": {
        "light": "Switch to light mode",
        "dark": "Switch to dark mode"
      },
      "themeDrive": {
        "light": {
          "title": "Day mode engaged",
          "subtitle": "Morning drive"
        },
        "dark": {
          "title": "Night mode engaged",
          "subtitle": "After-hours drive"
        },
        "brand": "SpareLab"
      }
    },
    "telemetry": {
      "requestedParts": [
        {
          "partName": "Oil filter",
          "quantity": 1,
          "unit": "Nos"
        },
        {
          "partName": "Air filter",
          "quantity": 1,
          "unit": "Nos"
        },
        {
          "partName": "Brake pads",
          "quantity": 1,
          "unit": "Set"
        }
      ],
      "enquiryStages": {
        "enquiry": {
          "title": "Enquiry",
          "description": "Three part requests sent to Apex Tech Autospares."
        },
        "quotation": {
          "title": "Quotation",
          "description": "A quote for all three requested parts is ready."
        },
        "purchase": {
          "title": "Purchase",
          "description": "Quote accepted and purchase confirmed with the supplier."
        },
        "delivered": {
          "title": "Delivered",
          "description": "All requested parts delivered to your workshop."
        }
      },
      "enquiryNumber": "ENQ-SL-8842",
      "vendorDescription": "Verified Tier-1 Distro · Bay 4 Node",
      "encryptionLabel": "Encrypted RFQ",
      "unitLabel": "Quantity type",
      "createdTitle": "Enquiry created.",
      "quoteSummary": "{count} items · {vendor}",
      "taxLabel": "incl. taxes",
      "acceptedLabel": "Quote Accepted",
      "trackingTitle": "Consignment telemetry",
      "certificateDescription": "Filter authenticity and delivery details",
      "certificateLink": "View certificate",
      "assuranceLabel": "SpareLab quality assurance",
      "vendorInitials": "AT",
      "vendorName": "Apex Tech Autospares",
      "cartTitle": "Enquiry cart",
      "partLabel": "Part name",
      "quantityLabel": "Quantity",
      "price": "₹3,250",
      "certificateTitle": "Digital QA Certificate",
      "doneLabel": "Done",
      "createdMessage": "We're checking availability for all three requested parts.",
      "quotedParts": "Oil filter, air filter & brake pads",
      "quoteLabel": "Quote",
      "totalLabel": "Total quote",
      "acceptLabel": "Accept Quote",
      "readyLabel": "Quote ready",
      "receivedLabel": "Enquiry received",
      "awaitingLabel": "Awaiting enquiry",
      "completeLabel": "Complete",
      "progressLabel": "In progress",
      "upcomingLabel": "Upcoming",
      "itemsLabel": "Enquiry cart items",
      "typingLabel": "Automatically entering requested parts",
      "sendLabel": "Automatically sending part request",
      "stepsLabel": "Consignment progress",
      "closeLabel": "Close certificate",
      "typingPlaceholder": "Adding requested parts...",
      "enquiryLabel": "Enquiry",
      "certificateBanner": "Digital QA Certificate #QA-89104",
      "certificateReference": "Certificate #QA-89104 · Order #SL-8842-MH",
      "certificateChecks": [
        "Oil filter authenticity verified",
        "Air filter specification verified",
        "Brake pad set and supplier order confirmed",
        "Delivery handoff recorded"
      ]
    },
    "trust": {
      "trustCards": [
        {
          "icon": "ShieldCheck",
          "tag": "Vehicle & personal privacy",
          "title": "Customer Data Protection",
          "text": "Vehicle details, customer service history, and enquiry data are stored securely and kept confidential.",
          "assurance": "Confidential owner records"
        },
        {
          "icon": "BriefcaseBusiness",
          "tag": "Garage & supplier protection",
          "title": "Secure Business Information",
          "text": "Trade margins, client lists, vendor quotes, and commercial records remain private to your business.",
          "assurance": "Private trade negotiations"
        },
        {
          "icon": "CloudCheck",
          "tag": "Cloud security",
          "title": "Encrypted Cloud Infrastructure",
          "text": "Platform communications and sensitive records are safeguarded through encrypted cloud infrastructure.",
          "assurance": "Protected cloud channels"
        }
      ],
      "eyebrow": "Your data. Your business. Protected.",
      "description": "In an industry built on trust, SpareLab protects sensitive vehicle records, confidential garage-vendor negotiations, quotes, and customer communications.",
      "title": "Customer and business data.",
      "highlight": "Safe, secure, and encrypted in the cloud.",
      "bannerTitle": "Built for trust between customers and automotive businesses:",
      "bannerDescription": "SpareLab keeps information shared across the automotive marketplace safe, private, and protected.",
      "linkLabel": "Learn about Trust & Safety"
    },
    "vehicle-categories": {
      "categories": [
        {
          "id": "parts",
          "label": "Spare Parts",
          "icon": "Wrench",
          "title": "Everything your vehicle needs.",
          "highlight": "Closer than you think.",
          "description": "Find genuine parts, trusted garages, and automotive services in one unified marketplace.",
          "searchPlaceholder": "Search OEM part number, part name, or category...",
          "primaryLabel": "Explore Parts",
          "primaryHref": "/inventory"
        },
        {
          "id": "garages",
          "label": "Nearby Garages",
          "icon": "Warehouse",
          "title": "Trusted garages.",
          "highlight": "Right around the corner.",
          "description": "Discover verified workshops and automotive specialists near you.",
          "searchPlaceholder": "Search garages, services, or locations...",
          "primaryLabel": "Find Garages",
          "primaryHref": "/garages"
        },
        {
          "id": "tyres",
          "label": "Tyres",
          "icon": "CircleDot",
          "title": "The right tyres.",
          "highlight": "For every road.",
          "description": "Find vehicle-compatible tyres from trusted retailers and specialists.",
          "searchPlaceholder": "Search by vehicle, tyre size, or brand...",
          "primaryLabel": "Explore Tyres",
          "primaryHref": "/tyres"
        },
        {
          "id": "accessories",
          "label": "Accessories",
          "icon": "CarFront",
          "title": "Upgrade your drive.",
          "highlight": "Make it yours.",
          "description": "Discover automotive accessories for comfort, utility, and everyday driving.",
          "searchPlaceholder": "Search accessories for your vehicle...",
          "primaryLabel": "Browse Accessories",
          "primaryHref": "/accessories"
        },
        {
          "id": "wash",
          "label": "Car Wash",
          "icon": "Bubbles",
          "title": "Care that shows.",
          "highlight": "Inside and out.",
          "description": "Find nearby car wash and detailing professionals with transparent services.",
          "searchPlaceholder": "Search car wash or detailing near you...",
          "primaryLabel": "Find Car Wash",
          "primaryHref": "/car-wash"
        },
        {
          "id": "insurance",
          "label": "Insurance",
          "icon": "ShieldCheck",
          "title": "Protection made simple.",
          "highlight": "Ride with confidence.",
          "description": "Explore automotive insurance and vehicle protection services in one place.",
          "searchPlaceholder": "Search insurance services...",
          "primaryLabel": "Explore Insurance",
          "primaryHref": "/insurance"
        },
        {
          "id": "towing",
          "label": "Towing",
          "icon": "Truck",
          "title": "Help when you need it.",
          "highlight": "Wherever you are.",
          "description": "Connect with nearby towing and roadside-assistance providers quickly.",
          "searchPlaceholder": "Search towing or roadside assistance...",
          "primaryLabel": "Find Towing",
          "primaryHref": "/towing"
        }
      ]
    },
    "workflow": {
      "workflow": [
        {
          "number": "01",
          "title": "Raise an enquiry",
          "description": "Tell us the part number, name, or send a photo, along with your vehicle brand, model, and trim. A VIN helps us confirm exact fitment.",
          "note": "Part number, name, photo, or VIN",
          "icon": "Search"
        },
        {
          "number": "02",
          "title": "We source from verified vendors",
          "description": "Our procurement team searches its network of verified, authorised vendors for genuine OE parts. No market haggling required.",
          "note": "Genuine OE parts sourced first",
          "icon": "Zap"
        },
        {
          "number": "03",
          "title": "Get a clear quote",
          "description": "Review one consolidated quote with the part, OE / OEM / OES classification, price, and delivery time. No hidden charges.",
          "note": "Classification on every quote",
          "icon": "ClipboardCheck"
        },
        {
          "number": "04",
          "title": "Accept and pay securely",
          "description": "Accept the quote and pay by UPI QR or bank transfer. Your order is confirmed to the vendor only after payment is verified.",
          "note": "Payment verified before confirmation",
          "icon": "LockKeyhole"
        },
        {
          "number": "05",
          "title": "Track your order",
          "description": "Follow your order from confirmation through dispatch, with updates in your Sparelab chat — the same thread where your enquiry began.",
          "note": "Updates in your enquiry chat",
          "icon": "Activity"
        },
        {
          "number": "06",
          "title": "Delivered to your door",
          "description": "The right part arrives at your workshop or fleet yard. If there is a wrong part or quality issue, our team handles the return with the vendor.",
          "note": "Returns handled with the vendor",
          "icon": "Truck"
        }
      ],
      "testimonials": [
        {
          "quote": "One RFQ in the morning and the genuine part is at my workshop by evening. Sparelab has replaced three phone calls and a market run.",
          "name": "Ravi Kumar",
          "role": "RK Auto Garage, Bengaluru",
          "initials": "RK"
        },
        {
          "quote": "For a 40-vehicle fleet, downtime is everything. Verified OE parts with a clear quote before we commit — that's why we moved our sourcing here.",
          "name": "Meera Nair",
          "role": "Fleet operations, Chennai",
          "initials": "MN"
        },
        {
          "quote": "As a vendor, I list my stock once and get serious, ready-to-buy demand. Payments are clean and the process is transparent.",
          "name": "Imran Shaikh",
          "role": "Authorised parts distributor, Pune",
          "initials": "IS"
        }
      ],
      "eyebrow": "The Sparelab process",
      "title": "From enquiry to delivery",
      "highlight": "in six steps.",
      "description": "A clear journey from your first request to the right part at your workshop or fleet yard.",
      "reviewsEyebrow": "What buyers and sellers say",
      "reviewsTitle": "Trusted on both sides of every order.",
      "ratingLabel": "5 out of 5 stars"
    },
    "layout": {
      "sections": [
        "navigation",
        "hero",
        "network",
        "trust",
        "search",
        "products",
        "oe-promise",
        "workflow",
        "telemetry",
        "categories",
        "footer",
        "backToTop"
      ],
      "signInHref": "#footer",
      "getStartedHref": "#vendors",
      "servicesHref": "#services",
      "garageHref": "#workflow",
      "catalogHref": "#services",
      "searchHref": "#footer",
      "trustHref": "#footer",
      "homeHref": "#top"
    }
  }
}$home$::jsonb;
  home pages%ROWTYPE;
  draft jsonb;
  legacy jsonb;
  owner_id uuid;
  version_id uuid;
BEGIN
  SELECT user_id INTO STRICT owner_id FROM cms_admin;
  INSERT INTO pages(slug,title) VALUES ('home','SpareLab') ON CONFLICT (slug) DO NOTHING;
  SELECT * INTO STRICT home FROM pages WHERE slug='home' FOR UPDATE;
  IF home.kind <> 'page' OR home.archived_at IS NOT NULL THEN
    RAISE EXCEPTION 'Home is archived or has the wrong page type';
  END IF;
  IF home.published_version_id IS NOT NULL OR EXISTS (SELECT FROM page_versions WHERE page_id=home.id) THEN
    RAISE NOTICE 'Skipped existing publication history';
    RETURN;
  END IF;
  IF home.draft_revision <> 1 THEN
    RAISE EXCEPTION 'Edited draft preserved. Review and publish through CMS.';
  END IF;
  SELECT content INTO draft FROM page_drafts WHERE page_id=home.id FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO page_drafts(page_id,content,schema_version) VALUES(home.id,payload,1);
  ELSIF draft <> payload THEN
    -- Original homepage before layout and category links were added.
    legacy := jsonb_set(payload #- '{landing,layout}', '{landing,categories,categories}',
      (SELECT jsonb_agg(item - 'href' ORDER BY n)
       FROM jsonb_array_elements(payload #> '{landing,categories,categories}') WITH ORDINALITY AS c(item,n)));
    IF draft IS DISTINCT FROM legacy THEN
      RAISE EXCEPTION 'Custom draft preserved. Review and publish through CMS.';
    END IF;
    UPDATE page_drafts SET content=payload,updated_at=now(),updated_by=NULL WHERE page_id=home.id;
    UPDATE pages SET draft_revision=draft_revision+1 WHERE id=home.id;
  END IF;
  INSERT INTO page_versions(page_id,version_number,content,schema_version,created_by)
    VALUES(home.id,1,payload,1,owner_id) RETURNING id INTO version_id;
  UPDATE pages SET published_version_id=version_id,updated_at=now() WHERE id=home.id;
  INSERT INTO audit_events(action,resource_type,resource_id,request_id,metadata)
    VALUES('content.seed','page',home.id,gen_random_uuid(),'{"source":"sparelab-landing-page","version":1}');
END;
$seed$;

SELECT p.slug,p.draft_revision,v.version_number AS published_version,
  (SELECT count(*) FROM jsonb_object_keys(v.content->'landing')) AS landing_groups
FROM pages p LEFT JOIN page_versions v ON v.id=p.published_version_id WHERE p.slug='home';
