-- ============================================================================
-- AgroSeed Platform — Seed Data (Supabase PostgreSQL)
-- Scientifically grounded dataset of traditional & climate-resilient Indian
-- crop varieties, climate-stressed regions, suitability matches, and seed banks.
-- Execute in Supabase SQL Editor immediately after schema.sql.
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1. CROP VARIETIES (33 varieties across Rice, Wheat, Millet, Pulses, Oilseeds)
-- ============================================================================

INSERT INTO public.crop_varieties (
  id, name, local_names, crop_type, category, origin_state, origin_district,
  description, drought_tolerance, flood_tolerance, salinity_tolerance,
  heat_tolerance, cold_tolerance, pest_resistance, yield_potential,
  maturity_days, water_requirement, soil_type_preference, altitude_range,
  season, nutritional_highlights, source_reference, data_confidence, image_url
) VALUES
-- ----------------------------------------------------------------------------
-- RICE (11 varieties)
-- ----------------------------------------------------------------------------
(
  gen_random_uuid(),
  'Pokkali',
  ARRAY['Pokkali', 'Chettivirippu', 'Orkayama'],
  'Rice',
  'Landrace',
  'Kerala',
  'Ernakulam',
  'Ancient tidal coastal rice landrace cultivated in waterlogged brackish Pokkali fields of central Kerala using organic zero-input rotational rice-prawn farming.',
  2, 5, 5, 3, 1, 4,
  'Medium', 120, 'High',
  ARRAY['Coastal Saline', 'Alluvial', 'Acid Sulfate Clay'],
  '0-10 m',
  'Kharif',
  'Rich in antioxidants, magnesium, potassium, and resistant dietary starch with low glycemic index.',
  'ICAR-NBPGR Indigenous Rice Passport Data; Kerala Agricultural University (KAU) Vyttila Rice Research Station',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'Sahbhagi Dhan',
  ARRAY['Sahbhagi Dhan', 'IR74371-70-1-1'],
  'Rice',
  'Released Cultivar',
  'Bihar',
  'Patna',
  'Early-maturing drought-tolerant upland and rainfed shallow lowland rice developed through participatory varietal selection across eastern India.',
  5, 2, 2, 4, 2, 4,
  'High', 105, 'Low',
  ARRAY['Sandy Loam', 'Red Loam', 'Alluvial'],
  '0-500 m',
  'Kharif',
  'Good milling recovery (64%) with balanced amylose content (22%) and moderate zinc retention under moisture stress.',
  'ICAR-RCER Patna; ICAR-NRRI Cuttack; IRRI Stress-Tolerant Rice for Africa and South Asia (STRASA)',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'Swarna-Sub1',
  ARRAY['Swarna-Sub1', 'MTU 7029-Sub1'],
  'Rice',
  'Released Cultivar',
  'Odisha',
  'Cuttack',
  'Submergence-tolerant rice carrying the SUB1A QTL introgressed from traditional Odisha landrace FR13A, surviving complete inundation for up to 14 days.',
  2, 5, 2, 3, 2, 4,
  'High', 145, 'High',
  ARRAY['Alluvial', 'Clay Loam', 'Silty Clay'],
  '0-300 m',
  'Kharif',
  'High head-rice recovery with intermediate amylose content suitable for eastern Indian parboiled and raw rice diets.',
  'ICAR-NRRI Cuttack; IRRI-NBPGR Submergence Tolerance Germplasm Evaluation Reports',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'Kalinga III',
  ARRAY['Kalinga-III', 'CR 237-1'],
  'Rice',
  'Released Cultivar',
  'Odisha',
  'Cuttack',
  'Extra-early upland rice adapted to bunded and unbunded rainfed uplands with rapid early vigor and escape from terminal drought.',
  5, 1, 2, 4, 2, 3,
  'Medium', 85, 'Low',
  ARRAY['Red Loam', 'Laterite', 'Sandy Loam'],
  '0-600 m',
  'Kharif',
  'Slender white grain with rapid cooking quality and high digestibility suited for tribal rainfed belts.',
  'ICAR-NRRI (CRRI) Cuttack Uplands Catalog; ICAR-IIRR Hyderabad Varietal Database',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'Kalanamak',
  ARRAY['Kalanamak', 'Buddha Rice', 'Kala Namak'],
  'Rice',
  'Landrace',
  'Uttar Pradesh',
  'Siddharthnagar',
  'GI-tagged heritage black-husked aromatic non-basmati rice cultivated in the Tarai belt since the Buddhist era, adapted to shallow waterlogged lowlands.',
  2, 4, 3, 3, 2, 4,
  'Medium', 145, 'High',
  ARRAY['Alluvial', 'Clay Loam', 'Tarai Silty Loam'],
  '80-250 m',
  'Kharif',
  'High iron (up to 4.2 mg/100g) and zinc content, rich in beta-carotene precursors and aromatic volatile 2-AP.',
  'ICAR-IIRR Hyderabad; NBPGR Tarai Rice Landrace Collection; PRDF Gorakhpur',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'Navara',
  ARRAY['Navara', 'Njavara', 'Shashtika'],
  'Rice',
  'Landrace',
  'Kerala',
  'Palakkad',
  'Short-duration GI-tagged medicinal red/black-glumed rice landrace prized in Ayurveda for Panchakarma therapies and early monsoon resilience.',
  4, 3, 2, 4, 1, 4,
  'Low', 75, 'Medium',
  ARRAY['Laterite', 'Alluvial', 'Red Loam'],
  '0-400 m',
  'Kharif',
  'Exceptionally high free amino acids, flavonoids, dietary fiber, iron, and zinc in the red pericarp bran layer.',
  'NBPGR Thrissur Regional Station; KAU Pattambi Ayurvedic Rice Monograph',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'Getu',
  ARRAY['Getu', 'Getu Dhan'],
  'Rice',
  'Landrace',
  'Bihar',
  'Darbhanga',
  'Traditional tall indica landrace adapted to deep-water basins and brackish coastal marshes, capable of rapid internode elongation under rising floodwater.',
  2, 5, 4, 3, 2, 4,
  'Medium', 150, 'High',
  ARRAY['Alluvial', 'Silty Clay', 'Coastal Saline'],
  '0-150 m',
  'Kharif',
  'Coarse red-tinged kernel with high amylose and sustained energy release favored in flood-prone rural households.',
  'NBPGR Eastern Regional Germplasm Archive; ICAR-CSSRI & ICAR-IIRR Salt-Flood Screening Trials',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'Jalpriya',
  ARRAY['Jalpriya', 'NDGR-21'],
  'Rice',
  'Released Cultivar',
  'Uttar Pradesh',
  'Ayodhya',
  'Semi-deep water rice bred for stagnant waterlogged plains (50-100 cm water depth) in the middle Gangetic and Ghaghara flood basins.',
  2, 5, 2, 3, 2, 4,
  'Medium', 155, 'High',
  ARRAY['Alluvial', 'Clay Loam', 'Silty Clay'],
  '50-200 m',
  'Kharif',
  'Bold white grain with high starch stability and strong straw preventing lodging when floodwaters recede.',
  'ANDUAT Kumarganj (Faizabad); ICAR-IIRR Deepwater Rice Coordinated Trials',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'Aathira',
  ARRAY['Aathira', 'PTB-51', 'Athira'],
  'Rice',
  'Released Cultivar',
  'Kerala',
  'Palakkad',
  'Resilient red-kerneled rice selection from Kerala Agricultural University exhibiting tolerance to coastal salinity, iron toxicity, and erratic monsoon dry spells.',
  3, 4, 4, 3, 1, 4,
  'High', 125, 'Medium',
  ARRAY['Coastal Saline', 'Laterite', 'Alluvial'],
  '0-300 m',
  'Kharif',
  'Red pericarp rich in anthocyanins, phenolic antioxidants, and B-complex vitamins when consumed parboiled.',
  'Kerala Agricultural University (RARS Pattambi); ICAR-IIRR AICRIP Saline-Alkaline Trials',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'Lunishree',
  ARRAY['Lunishree', 'CR 1014 Mutant'],
  'Rice',
  'Released Cultivar',
  'Assam',
  'Morigaon',
  'Coastal salinity and flash-flood tolerant tall-statured rice line thriving in cyclonic tidal fringes and waterlogged low-lying river valleys.',
  2, 5, 5, 3, 2, 4,
  'Medium', 145, 'High',
  ARRAY['Coastal Saline', 'Silty Clay', 'Alluvial'],
  '0-100 m',
  'Kharif',
  'Long slender non-lodging grain with good cooking elongation and high potassium-to-sodium ion exclusion.',
  'ICAR-NRRI Cuttack Coastal Salinity Program; Assam Agricultural University Floodplain Records',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'Shalimar Rice-1',
  ARRAY['Shalimar Rice-1', 'SR-1', 'SKUA-402'],
  'Rice',
  'Released Cultivar',
  'Jammu and Kashmir',
  'Srinagar',
  'Cold-tolerant high-altitude japonica-indica rice adapted to irrigated temperate valleys (1500-1850 m) with cool night temperatures and blast resistance.',
  2, 2, 1, 2, 5, 4,
  'High', 138, 'Medium',
  ARRAY['Mountain', 'Alluvial', 'Clay Loam'],
  '1400-1850 m',
  'Kharif',
  'Bold translucent grain with high cooked softness and elevated zinc uptake in cool temperate soils.',
  'SKUAST-Kashmir (MRCFC Khudwani); ICAR-IIRR High-Altitude Rice Network',
  'High',
  NULL
),

-- ----------------------------------------------------------------------------
-- WHEAT (6 varieties)
-- ----------------------------------------------------------------------------
(
  gen_random_uuid(),
  'C-306',
  ARRAY['C-306', 'Sharbati Rainfed', 'Desi C-306'],
  'Wheat',
  'Released Cultivar',
  'Rajasthan',
  'Sikar',
  'Iconic tall rainfed bread wheat renowned across northern and central India for deep root architecture, drought resilience, and superior chapati quality.',
  5, 1, 2, 4, 3, 3,
  'Medium', 135, 'Low',
  ARRAY['Sandy Loam', 'Alluvial', 'Black'],
  '100-700 m',
  'Rabi',
  'High protein (12.5-13.5%), high iron and zinc bioavailability, and prized sweet nutty chapati texture.',
  'ICAR-IIWBR Karnal; CCS HAU Hisar Historical Rainfed Wheat Trials; NBPGR',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'HD-2967',
  ARRAY['HD-2967', 'Pusa-2967'],
  'Wheat',
  'Released Cultivar',
  'Punjab',
  'Ludhiana',
  'Widely adapted northwestern plains bread wheat combining terminal heat tolerance, lodging resistance, and broad-spectrum yellow rust resistance.',
  3, 2, 2, 5, 3, 5,
  'High', 142, 'Medium',
  ARRAY['Alluvial', 'Clay Loam', 'Sandy Loam'],
  '100-500 m',
  'Rabi',
  'Strong gluten strength (12% protein) and high hectoliter weight ideal for unleavened flatbreads.',
  'ICAR-IARI New Delhi; ICAR-IIWBR Karnal All India Coordinated Wheat Trials',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'Lok-1',
  ARRAY['Lok-1', 'Lokwan'],
  'Wheat',
  'Released Cultivar',
  'Madhya Pradesh',
  'Sehore',
  'Farmer-institutional selection originating from Lok Bharti (Gujarat) and widely adopted across Madhya Pradesh for drought and heat resilience in black soils.',
  5, 1, 2, 4, 2, 3,
  'High', 118, 'Low',
  ARRAY['Black', 'Clay Loam', 'Sandy Loam'],
  '200-650 m',
  'Rabi',
  'Bold amber lustrous grain with 12-13% protein, high sedimentation value, and superior chapati softness.',
  'ICAR-IIWBR Central Zone Wheat Catalog; JNKVV Jabalpur; Lok Bharti Sanosara',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'KRL-210',
  ARRAY['KRL-210', 'Karnal Salt Wheat 210'],
  'Wheat',
  'Released Cultivar',
  'Haryana',
  'Karnal',
  'Salt- and sodicity-tolerant semi-dwarf bread wheat developed by ICAR-CSSRI for saline-alkaline soils (pH up to 9.3 and ECe up to 6.5 dS/m).',
  4, 2, 5, 4, 3, 4,
  'High', 135, 'Medium',
  ARRAY['Saline', 'Alkaline', 'Alluvial'],
  '50-400 m',
  'Rabi',
  'Maintains low Na+/K+ leaf ratio under salt stress while delivering 11.8% grain protein and good Zn content.',
  'ICAR-CSSRI Karnal Salt-Affected Soil Crop Breeding Program; ICAR-IIWBR',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'Raj-3765',
  ARRAY['Raj-3765', 'Durgapura Late Wheat'],
  'Wheat',
  'Released Cultivar',
  'Rajasthan',
  'Jaipur',
  'Late-sown heat-tolerant wheat variety thriving under hot dry winds during grain filling across arid and semi-arid northwestern plains.',
  4, 1, 3, 5, 3, 4,
  'High', 115, 'Low',
  ARRAY['Sandy Loam', 'Alluvial', 'Sandy'],
  '150-500 m',
  'Rabi',
  'Amber hard grain with 12.2% protein and high water absorption capacity for chapati making.',
  'RARI Durgapura (SKNAU Jobner); ICAR-IIWBR Heat-Tolerance Screening Network',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'VL Gehun 907',
  ARRAY['VL-907', 'Him Palam Gehun'],
  'Wheat',
  'Released Cultivar',
  'Uttarakhand',
  'Almora',
  'Cold-hardy hill wheat bred for timely sown rainfed and irrigated terraced fields across the Northwestern Himalayan states up to 2200 m elevation.',
  4, 1, 1, 2, 5, 5,
  'High', 165, 'Low',
  ARRAY['Mountain', 'Forest Loam', 'Sandy Loam'],
  '1000-2200 m',
  'Rabi',
  'High grain zinc and iron concentration with durable resistance to stripe and leaf rusts.',
  'ICAR-VPKAS Almora; ICAR-IIWBR Northern Hills Zone Varietal Release Records',
  'High',
  NULL
),

-- ----------------------------------------------------------------------------
-- MILLET (6 varieties)
-- ----------------------------------------------------------------------------
(
  gen_random_uuid(),
  'HHB-67 Improved',
  ARRAY['HHB-67 Improved', 'Sathi Bajra Improved'],
  'Millet',
  'Released Cultivar',
  'Rajasthan',
  'Barmer',
  'Ultra-early maturing pearl millet (62-65 days) developed with marker-assisted downy mildew resistance, specifically engineered to escape severe Thar Desert drought.',
  5, 1, 3, 5, 1, 5,
  'High', 65, 'Low',
  ARRAY['Sandy', 'Arid', 'Sandy Loam'],
  '100-500 m',
  'Kharif',
  'High dietary fiber, iron (~55 ppm), zinc (~40 ppm), and dual-purpose grain plus nutritious dry stover.',
  'CCS HAU Hisar; ICRISAT; ICAR-AICRP on Pearl Millet (Jodhpur)',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'Gujarat Bajra Hybrid-1',
  ARRAY['GHB-1', 'GBH-1', 'Gujarat Bajra-1'],
  'Millet',
  'Released Cultivar',
  'Gujarat',
  'Jamnagar',
  'Heat- and moisture-stress resilient pearl millet adapted to Saurashtra semi-arid and coastal-fringe soils with high tillering and heat-tolerant pollen.',
  5, 1, 3, 5, 1, 4,
  'High', 75, 'Low',
  ARRAY['Sandy Loam', 'Black', 'Saline'],
  '0-400 m',
  'Kharif',
  'Rich in slow-digesting complex carbohydrates, iron, magnesium, and heart-healthy unsaturated lipids.',
  'Junagadh Agricultural University (JAU Jamnagar); ICAR-IIMR Pearl Millet Archive',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'CO-9',
  ARRAY['CO-9 Ragi', 'CO-9 Keppai'],
  'Millet',
  'Released Cultivar',
  'Tamil Nadu',
  'Coimbatore',
  'Drought-hardy white-grained finger millet (ragi) selection from Tamil Nadu Agricultural University suited to low-rainfall red and lateritic uplands.',
  5, 1, 2, 4, 2, 4,
  'Medium', 100, 'Low',
  ARRAY['Red Loam', 'Red Sandy', 'Sandy Loam'],
  '100-1200 m',
  'Kharif',
  'Exceptionally high calcium (~340 mg/100g), low phytic acid white-seed coat, and high methionine amino acid.',
  'Tamil Nadu Agricultural University (TNAU Coimbatore); ICAR-IIMR Small Millets Catalog',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'GPU-67',
  ARRAY['GPU-67 Ragi', 'GKVK Finger Millet 67'],
  'Millet',
  'Released Cultivar',
  'Karnataka',
  'Bengaluru Rural',
  'Semi-dwarf non-lodging finger millet (ragi) tolerant to mid-season dry spells and neck/finger blast disease across southern Deccan rainfed zones.',
  5, 1, 2, 4, 2, 5,
  'High', 115, 'Low',
  ARRAY['Red Loam', 'Laterite', 'Sandy Loam'],
  '300-1400 m',
  'Kharif',
  'High calcium (350+ mg/100g), polyphenols, and slow glycemic release suited for diabetes-preventive diets.',
  'UAS Bengaluru (PC Unit AICRP Small Millets); ICAR-IIMR Hyderabad',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'DHBH-87',
  ARRAY['DHBH-87', 'Desert Heat Bajra 87'],
  'Millet',
  'Released Cultivar',
  'Rajasthan',
  'Bikaner',
  'Extreme heat- and drought-resilient arid-zone pearl millet cultivar sustaining seed set under daytime canopy temperatures exceeding 44 C.',
  5, 1, 3, 5, 1, 4,
  'Medium', 72, 'Low',
  ARRAY['Sandy', 'Arid', 'Sandy Loam'],
  '100-450 m',
  'Kharif',
  'Nutrient-dense grain high in iron, phosphorus, and niacin with high dry-fodder yield for arid livestock.',
  'ICAR-CAZRI Jodhpur; ICAR-AICRP on Pearl Millet Arid Zone Trials',
  'Medium',
  NULL
),
(
  gen_random_uuid(),
  'VL Mandua 352',
  ARRAY['VL-352', 'VL Mandua-352', 'Koda Pahadi'],
  'Millet',
  'Released Cultivar',
  'Uttarakhand',
  'Almora',
  'Short-duration cold-adapted Himalayan finger millet maturing reliably in cool rainfed hill terraces across Uttarakhand, Himachal Pradesh, and Northeast hills.',
  4, 1, 1, 3, 5, 4,
  'High', 98, 'Low',
  ARRAY['Mountain', 'Sandy Loam', 'Red Loam'],
  '900-2000 m',
  'Kharif',
  'High calcium (344 mg/100g), iron, and dietary fiber; naturally gluten-free mountain staple.',
  'ICAR-VPKAS Almora; ICAR-IIMR Small Millets Hill Zone Compendium',
  'High',
  NULL
),

-- ----------------------------------------------------------------------------
-- PULSES (5 varieties)
-- ----------------------------------------------------------------------------
(
  gen_random_uuid(),
  'Pusa Vishal',
  ARRAY['Pusa Vishal', 'Pusa Bold Mung'],
  'Pulses',
  'Released Cultivar',
  'Delhi',
  'New Delhi',
  'Extra-short-duration bold-seeded mungbean (green gram) with synchronous pod maturity and strong drought-escape capacity across spring/summer and kharif.',
  5, 1, 2, 4, 2, 4,
  'High', 62, 'Low',
  ARRAY['Sandy Loam', 'Alluvial', 'Red Loam'],
  '50-600 m',
  'Zaid',
  '24% easily digestible plant protein, rich in folate, potassium, and resistant starch.',
  'ICAR-IARI New Delhi Division of Genetics; ICAR-IIPR Kanpur Pulses Catalog',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'IPM-02-14',
  ARRAY['IPM 02-14', 'Shikha Mung'],
  'Pulses',
  'Released Cultivar',
  'Madhya Pradesh',
  'Jabalpur',
  'Heat-tolerant mungbean resistant to Mungbean Yellow Mosaic Virus (MYMV), sustaining pod set at 40-43 C during summer and central Indian dry spells.',
  4, 1, 2, 5, 1, 5,
  'High', 64, 'Low',
  ARRAY['Black', 'Alluvial', 'Sandy Loam'],
  '100-600 m',
  'Zaid',
  'High protein (24.5%), low flatulence oligosaccharides, and superior iron and zinc bio-fortification profile.',
  'ICAR-IIPR Kanpur; JNKVV Jabalpur Central Zone Pulses Trials',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'Pratap Urd-1',
  ARRAY['Pratap Urd-1', 'RBU-38', 'PU-1'],
  'Pulses',
  'Released Cultivar',
  'Rajasthan',
  'Udaipur',
  'Drought-hardy rainfed black gram (uradbean) adapted to semi-arid undulating lands and low-input intercropping systems with pearl millet or sorghum.',
  5, 1, 2, 4, 2, 4,
  'Medium', 74, 'Low',
  ARRAY['Sandy Loam', 'Black', 'Red Loam'],
  '200-700 m',
  'Kharif',
  '25% protein, high mucilage and iron content, plus significant atmospheric nitrogen fixation (40-50 kg N/ha).',
  'MPUAT Udaipur; ICAR-IIPR Kanpur AICRP MULLaRP Varietal Records',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'Pant Lobia-4',
  ARRAY['Pant Lobia-4', 'PL-4', 'PGCP-12'],
  'Pulses',
  'Released Cultivar',
  'Uttarakhand',
  'Udham Singh Nagar',
  'Compact determinate early-maturing cowpea (lobia) bred for high-temperature summer and foothill/plains intercropping with rapid canopy closure.',
  4, 2, 2, 5, 2, 4,
  'High', 63, 'Low',
  ARRAY['Alluvial', 'Sandy Loam', 'Red Loam'],
  '100-1100 m',
  'Zaid',
  '23.5% protein, elevated methionine and lysine balance, and rich dietary fiber.',
  'GBPUAT Pantnagar; ICAR-IIPR Arid & Semi-Arid Legume Program',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'Meha',
  ARRAY['Meha', 'IPM 99-125'],
  'Pulses',
  'Released Cultivar',
  'Assam',
  'Jorhat',
  'Humid-tropics adapted mungbean tolerant to intermittent waterlogging, pre-harvest sprouting, and MYMV in eastern and northeastern river plains.',
  3, 4, 2, 3, 2, 5,
  'Medium', 68, 'Medium',
  ARRAY['Alluvial', 'Silty Clay', 'Sandy Loam'],
  '0-400 m',
  'Kharif',
  '24% protein with crisp cooking quality and high soil-nitrogen enrichment for rice-fallow systems.',
  'ICAR-IIPR Kanpur; Assam Agricultural University (AAU Jorhat) Rice-Fallow Pulse Trials',
  'High',
  NULL
),

-- ----------------------------------------------------------------------------
-- OILSEEDS (5 varieties)
-- ----------------------------------------------------------------------------
(
  gen_random_uuid(),
  'Kiran',
  ARRAY['Kiran', 'RLC-6', 'Kiran Alsi'],
  'Oilseeds',
  'Released Cultivar',
  'Rajasthan',
  'Kota',
  'Drought-hardy rainfed linseed (flaxseed) cultivar suited to conserved-moisture rabi cultivation across arid fringes and central-western drylands.',
  5, 1, 2, 4, 3, 4,
  'Medium', 118, 'Low',
  ARRAY['Black', 'Clay Loam', 'Sandy Loam'],
  '150-650 m',
  'Rabi',
  'Contains 41-43% oil with over 50% alpha-linolenic acid (omega-3 fatty acid) and heart-protective lignans.',
  'ICAR-IIOR Hyderabad; AICRP on Linseed (Kota/Kanpur) Rainfed Varietal Compendium',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'Gujarat Mustard-3',
  ARRAY['GM-3', 'Gujarat Sarso-3'],
  'Oilseeds',
  'Released Cultivar',
  'Gujarat',
  'Banaskantha',
  'Bold-seeded Indian mustard (Brassica juncea) adapted to coastal and inland saline soils with strong early vigor and high siliqua retention under heat.',
  4, 1, 4, 4, 2, 4,
  'High', 112, 'Low',
  ARRAY['Saline', 'Sandy Loam', 'Alluvial'],
  '0-350 m',
  'Rabi',
  '39-41% oil content with balanced erucic/oleic fatty acid profile and high glucosinolate defense.',
  'Sardarkrushinagar Dantiwada Agricultural University (SDAU); ICAR-DRMR Bharatpur',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'PKV-NT-11',
  ARRAY['PKV-NT-11', 'Akola Til-11'],
  'Oilseeds',
  'Released Cultivar',
  'Maharashtra',
  'Akola',
  'Drought-resilient white-seeded sesame selection bred for Vidarbha and Marathwada rainfed black cotton soils experiencing frequent mid-season dry spells.',
  5, 1, 2, 4, 1, 4,
  'Medium', 88, 'Low',
  ARRAY['Black', 'Red Loam', 'Sandy Loam'],
  '200-650 m',
  'Kharif',
  '48-50% oil content rich in sesamin and sesamolin natural antioxidants plus high bioavailable calcium.',
  'Dr. Panjabrao Deshmukh Krishi Vidyapeeth (PDKV Akola); ICAR-IIOR Hyderabad',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'CS-56',
  ARRAY['CS-56', 'CS 56 Mustard'],
  'Oilseeds',
  'Released Cultivar',
  'Rajasthan',
  'Bharatpur',
  'Salt- and drought-tolerant Indian mustard released by ICAR-CSSRI for saline-alkaline irrigated and rainfed belts (ECe up to 11 dS/m, pH up to 9.3).',
  5, 1, 5, 4, 3, 4,
  'High', 130, 'Low',
  ARRAY['Saline', 'Alkaline', 'Sandy Loam'],
  '50-400 m',
  'Rabi',
  '38-40% oil yield with high proline osmoprotection and low sodium accumulation in seed tissues.',
  'ICAR-CSSRI Karnal; ICAR-DRMR Bharatpur Salt-Tolerance Evaluation Reports',
  'High',
  NULL
),
(
  gen_random_uuid(),
  'JTS-8',
  ARRAY['JTS-8', 'Jawahar Til-8'],
  'Oilseeds',
  'Released Cultivar',
  'Madhya Pradesh',
  'Tikamgarh',
  'Heat- and moisture-stress tolerant white-seeded sesame cultivated across Bundelkhand and central Indian summer/kharif dryland tracts.',
  4, 1, 2, 5, 1, 4,
  'High', 84, 'Low',
  ARRAY['Red Sandy', 'Black', 'Sandy Loam'],
  '150-600 m',
  'Kharif',
  '49% oil content with high oleic-to-linoleic ratio, Vitamin E (tocopherols), and zinc-rich seed meal.',
  'JNKVV Jabalpur (ZARS Tikamgarh); ICAR-IIOR AICRP Sesame & Niger Reports',
  'High',
  NULL
);

-- ============================================================================
-- 2. CLIMATE REGIONS (22 regions across Drought, Flood, Salinity, Heat, Cold)
-- ============================================================================

INSERT INTO public.climate_regions (
  id, name, state, district, latitude, longitude, climate_zone,
  primary_stress, secondary_stresses, avg_rainfall_mm, avg_temperature_c,
  soil_types, current_crops, vulnerability_score, population_affected
) VALUES
-- Drought (5)
(
  gen_random_uuid(),
  'Barmer Arid Zone',
  'Rajasthan',
  'Barmer',
  25.750000, 71.390000,
  'Arid',
  'Drought',
  ARRAY['Heat', 'Salinity'],
  277, 27.60,
  ARRAY['Sandy', 'Arid', 'Sandy Loam'],
  ARRAY['Pearl Millet', 'Moth Bean', 'Cluster Bean', 'Sesame'],
  9.10, 2603751
),
(
  gen_random_uuid(),
  'Anantapur Rainshadow Belt',
  'Andhra Pradesh',
  'Anantapur',
  14.680000, 77.600000,
  'Semi-Arid',
  'Drought',
  ARRAY['Heat'],
  552, 28.40,
  ARRAY['Red Sandy', 'Red Loam', 'Black'],
  ARRAY['Groundnut', 'Finger Millet', 'Pigeonpea', 'Sorghum'],
  8.75, 4081148
),
(
  gen_random_uuid(),
  'Latur Marathwada Plateau',
  'Maharashtra',
  'Latur',
  18.400000, 76.560000,
  'Semi-Arid',
  'Drought',
  ARRAY['Heat'],
  740, 26.80,
  ARRAY['Black', 'Clay Loam'],
  ARRAY['Soybean', 'Pigeonpea', 'Sorghum', 'Black Gram'],
  8.40, 2454196
),
(
  gen_random_uuid(),
  'Gulbarga Deccan Dryland',
  'Karnataka',
  'Kalaburagi',
  17.330000, 76.830000,
  'Semi-Arid',
  'Drought',
  ARRAY['Heat'],
  777, 27.20,
  ARRAY['Black', 'Red Loam'],
  ARRAY['Pigeonpea', 'Sorghum', 'Pearl Millet', 'Chickpea'],
  8.20, 2566326
),
(
  gen_random_uuid(),
  'Jaisalmer Thar Desert',
  'Rajasthan',
  'Jaisalmer',
  26.920000, 70.900000,
  'Arid',
  'Drought',
  ARRAY['Heat', 'Salinity'],
  185, 27.10,
  ARRAY['Sandy', 'Arid'],
  ARRAY['Pearl Millet', 'Moth Bean', 'Mustard', 'Wheat'],
  9.50, 669919
),

-- Flood (5)
(
  gen_random_uuid(),
  'Dhemaji Brahmaputra Floodplain',
  'Assam',
  'Dhemaji',
  27.470000, 94.570000,
  'Humid',
  'Flood',
  ARRAY['Pest Outbreak'],
  2650, 23.80,
  ARRAY['Alluvial', 'Silty Clay', 'Sandy Loam'],
  ARRAY['Rice', 'Mustard', 'Black Gram', 'Mungbean'],
  9.20, 686133
),
(
  gen_random_uuid(),
  'Darbhanga Mithila Basin',
  'Bihar',
  'Darbhanga',
  26.170000, 85.900000,
  'Sub-Humid',
  'Flood',
  ARRAY['Heat'],
  1142, 25.40,
  ARRAY['Alluvial', 'Clay Loam', 'Silty Clay'],
  ARRAY['Rice', 'Wheat', 'Maize', 'Mungbean'],
  8.90, 3937385
),
(
  gen_random_uuid(),
  'Alappuzha Kuttanad Wetlands',
  'Kerala',
  'Alappuzha',
  9.490000, 76.330000,
  'Coastal',
  'Flood',
  ARRAY['Salinity'],
  2920, 27.50,
  ARRAY['Acid Sulfate Clay', 'Alluvial', 'Coastal Saline'],
  ARRAY['Rice', 'Coconut', 'Sesame'],
  8.65, 2127789
),
(
  gen_random_uuid(),
  'East Champaran Gandak Basin',
  'Bihar',
  'East Champaran',
  26.650000, 84.850000,
  'Sub-Humid',
  'Flood',
  ARRAY['Heat'],
  1240, 25.10,
  ARRAY['Alluvial', 'Tarai Silty Loam', 'Clay Loam'],
  ARRAY['Rice', 'Wheat', 'Sugarcane', 'Lentil'],
  8.70, 5099371
),
(
  gen_random_uuid(),
  'Morigaon Kopili-Brahmaputra Valley',
  'Assam',
  'Morigaon',
  26.250000, 92.340000,
  'Humid',
  'Flood',
  ARRAY['Salinity'],
  1880, 24.40,
  ARRAY['Alluvial', 'Silty Clay'],
  ARRAY['Rice', 'Jute', 'Mungbean', 'Mustard'],
  8.95, 957423
),

-- Salinity (5)
(
  gen_random_uuid(),
  'Bhavnagar Bhal Coastal Tract',
  'Gujarat',
  'Bhavnagar',
  21.760000, 72.150000,
  'Coastal',
  'Salinity',
  ARRAY['Drought', 'Heat'],
  610, 27.30,
  ARRAY['Coastal Saline', 'Black', 'Saline'],
  ARRAY['Wheat', 'Pearl Millet', 'Cotton', 'Mustard'],
  8.30, 2880365
),
(
  gen_random_uuid(),
  'South 24 Parganas Sundarbans',
  'West Bengal',
  'South 24 Parganas',
  22.160000, 88.430000,
  'Coastal',
  'Salinity',
  ARRAY['Flood'],
  1820, 26.50,
  ARRAY['Coastal Saline', 'Silty Clay', 'Alluvial'],
  ARRAY['Rice', 'Mungbean', 'Sunflower', 'Vegetables'],
  9.30, 8161961
),
(
  gen_random_uuid(),
  'Krishna Coastal Delta',
  'Andhra Pradesh',
  'Krishna',
  16.170000, 81.130000,
  'Coastal',
  'Salinity',
  ARRAY['Flood', 'Heat'],
  1030, 28.20,
  ARRAY['Coastal Saline', 'Alluvial', 'Clay Loam'],
  ARRAY['Rice', 'Black Gram', 'Mungbean', 'Cotton'],
  8.10, 4517398
),
(
  gen_random_uuid(),
  'Ramanathapuram Coastal Belt',
  'Tamil Nadu',
  'Ramanathapuram',
  9.370000, 78.830000,
  'Coastal',
  'Salinity',
  ARRAY['Drought', 'Heat'],
  827, 29.10,
  ARRAY['Coastal Saline', 'Red Sandy', 'Black'],
  ARRAY['Rice', 'Finger Millet', 'Chilli', 'Sesame'],
  8.55, 1353445
),
(
  gen_random_uuid(),
  'Khulna Sundarbans Delta',
  'Sundarbans',
  'Khulna',
  22.820000, 89.550000,
  'Coastal',
  'Salinity',
  ARRAY['Flood'],
  1785, 26.20,
  ARRAY['Coastal Saline', 'Silty Clay', 'Alluvial'],
  ARRAY['Rice', 'Sesame', 'Mungbean', 'Mustard'],
  9.15, 2318527
),

-- Heat (4)
(
  gen_random_uuid(),
  'Churu Arid Heat Belt',
  'Rajasthan',
  'Churu',
  28.300000, 74.970000,
  'Arid',
  'Heat',
  ARRAY['Drought', 'Cold'],
  355, 26.40,
  ARRAY['Sandy', 'Arid', 'Sandy Loam'],
  ARRAY['Pearl Millet', 'Moth Bean', 'Wheat', 'Mustard'],
  8.85, 2039547
),
(
  gen_random_uuid(),
  'Banda Bundelkhand Plain',
  'Uttar Pradesh',
  'Banda',
  25.470000, 80.340000,
  'Semi-Arid',
  'Heat',
  ARRAY['Drought'],
  860, 26.10,
  ARRAY['Black', 'Alluvial', 'Red Sandy'],
  ARRAY['Wheat', 'Chickpea', 'Sesame', 'Mungbean'],
  8.45, 1799410
),
(
  gen_random_uuid(),
  'Wardha Vidarbha Basin',
  'Maharashtra',
  'Wardha',
  20.740000, 78.600000,
  'Semi-Arid',
  'Heat',
  ARRAY['Drought'],
  1015, 27.40,
  ARRAY['Black', 'Clay Loam'],
  ARRAY['Cotton', 'Soybean', 'Sesame', 'Pigeonpea'],
  8.05, 1300774
),
(
  gen_random_uuid(),
  'Bikaner Northern Thar',
  'Rajasthan',
  'Bikaner',
  28.020000, 73.310000,
  'Arid',
  'Heat',
  ARRAY['Drought', 'Salinity'],
  265, 26.70,
  ARRAY['Sandy', 'Arid', 'Saline'],
  ARRAY['Pearl Millet', 'Cluster Bean', 'Mustard', 'Wheat'],
  8.90, 2363937
),

-- Cold (3)
(
  gen_random_uuid(),
  'Leh Cold Desert',
  'Ladakh',
  'Leh',
  34.150000, 77.580000,
  'Arid',
  'Cold',
  ARRAY['Drought'],
  102, 5.80,
  ARRAY['Mountain', 'Sandy Loam', 'Sandy'],
  ARRAY['Barley', 'Wheat', 'Buckwheat', 'Peas'],
  8.60, 133487
),
(
  gen_random_uuid(),
  'Shimla Mid-Himalayan Hills',
  'Himachal Pradesh',
  'Shimla',
  31.100000, 77.170000,
  'Sub-Humid',
  'Cold',
  ARRAY['Drought'],
  1480, 13.40,
  ARRAY['Mountain', 'Forest Loam', 'Sandy Loam'],
  ARRAY['Wheat', 'Finger Millet', 'Maize', 'Kidney Bean'],
  7.20, 814010
),
(
  gen_random_uuid(),
  'Srinagar Kashmir Valley',
  'Jammu and Kashmir',
  'Srinagar',
  34.080000, 74.800000,
  'Sub-Humid',
  'Cold',
  ARRAY['Flood'],
  710, 13.80,
  ARRAY['Mountain', 'Alluvial', 'Clay Loam'],
  ARRAY['Rice', 'Wheat', 'Saffron', 'Mustard'],
  7.60, 1236829
);

-- ============================================================================
-- 3. VARIETY-REGION MATCHES (50 curated matches across all 22 regions)
-- ============================================================================

WITH match_specs (
  variety_name, region_name, suitability_score, match_reasoning,
  evidence_sources, data_gaps, recommended_by
) AS (
  VALUES
  -- Barmer Arid Zone (Drought)
  (
    'HHB-67 Improved', 'Barmer Arid Zone', 96.50,
    'Extra-early 65-day maturity allows grain filling before Thar monsoon withdrawal; deep root system and downy mildew resistance directly address Barmer''s 277 mm rainfall ceiling.',
    ARRAY['ICAR-AICRP Pearl Millet Jodhpur Trials', 'ICRISAT Arid Rajasthan Adoption Survey'],
    ARRAY['Long-term micro-nutrient depletion under continuous pearl millet monocropping'],
    'Expert'
  ),
  (
    'DHBH-87', 'Barmer Arid Zone', 91.00,
    'High heat tolerance (5/5) and sandy soil adaptation sustain pollen viability during 45 C June-July sowing windows in western Barmer.',
    ARRAY['ICAR-CAZRI Jodhpur Arid Germplasm Evaluation'],
    ARRAY['Limited multi-location farmer-field yield data outside research stations'],
    'System'
  ),
  (
    'Pratap Urd-1', 'Barmer Arid Zone', 82.00,
    'Short-duration rainfed black gram fixes atmospheric nitrogen as an intercrop with pearl millet in sandy-loam eastern Barmer pockets.',
    ARRAY['MPUAT Udaipur Dryland Intercropping Trials'],
    ARRAY['Vulnerability to severe August dry spells >20 days without supplemental life-saving irrigation'],
    'System'
  ),

  -- Anantapur Rainshadow Belt (Drought)
  (
    'CO-9', 'Anantapur Rainshadow Belt', 93.00,
    'Drought-hardy finger millet thrives in Anantapur''s red sandy and red loam soils (552 mm rainfall), offering low water demand and high nutritional security.',
    ARRAY['TNAU Coimbatore Small Millets Database', 'ICAR-IIMR Rainshadow Trials'],
    ARRAY['District-specific post-harvest market linkage and dehulling infrastructure data'],
    'Expert'
  ),
  (
    'GPU-67', 'Anantapur Rainshadow Belt', 91.50,
    'Semi-dwarf lodging-resistant finger millet recovers rapidly after mid-season dry spells common in Rayalaseema and resists finger blast.',
    ARRAY['UAS Bengaluru AICRP Small Millets Trials', 'ANGRAU Anantapur Contingency Crop Plan'],
    ARRAY['Performance under consecutive two-year El Nino droughts needs longitudinal tracking'],
    'Expert'
  ),
  (
    'PKV-NT-11', 'Anantapur Rainshadow Belt', 86.00,
    '88-day drought-tolerant sesame diversifies Anantapur''s monocropped groundnut landscape on red and black transition soils.',
    ARRAY['ICAR-IIOR Sesame Contingency Crop Guidelines'],
    ARRAY['Local phyllody disease incidence in Anantapur kharif seasons'],
    'System'
  ),

  -- Latur Marathwada Plateau (Drought)
  (
    'PKV-NT-11', 'Latur Marathwada Plateau', 92.50,
    'Bred specifically for Maharashtra rainfed Vertisols (black cotton soils), surviving intermittent dry spells during reproductive stages.',
    ARRAY['Dr. PDKV Akola Oilseed Varietal Release', 'VNMKV Parbhani Marathwada Field Trials'],
    ARRAY['Optimal spacing under intercropping with Marathwada pigeonpea'],
    'Expert'
  ),
  (
    'Lok-1', 'Latur Marathwada Plateau', 89.00,
    'Requires minimal residual rabi moisture in Latur''s deep black soils and matures in 118 days before severe March heat.',
    ARRAY['ICAR-IIWBR Central & Peninsular Wheat Zone Trials'],
    ARRAY['Susceptibility to stem rust under rare unseasonal winter rains'],
    'Historical'
  ),
  (
    'Pratap Urd-1', 'Latur Marathwada Plateau', 85.50,
    '74-day rainfed black gram fits Marathwada''s kharif window on medium black soils and buffers farmers against soybean failure.',
    ARRAY['ICAR-IIPR MULLaRP Western Plateau Trials'],
    ARRAY['Regional pod-borer pressure under warm September humidity'],
    'System'
  ),

  -- Gulbarga Deccan Dryland (Drought)
  (
    'GPU-67', 'Gulbarga Deccan Dryland', 90.00,
    'High drought tolerance (5/5) and red/black soil versatility make GPU-67 a reliable nutri-cereal buffer in Kalaburagi''s rainfed uplands.',
    ARRAY['UAS Bengaluru Small Millets Coordinated Report', 'UAS Raichur Dryland Agronomy Records'],
    ARRAY['Adoption metrics on shallow gravelly soils in northern Kalaburagi'],
    'Expert'
  ),
  (
    'Kiran', 'Gulbarga Deccan Dryland', 86.50,
    'Drought-hardy rabi linseed leverages residual moisture stored in Gulbarga''s Vertisols without requiring winter canal irrigation.',
    ARRAY['ICAR-IIOR Linseed Coordinated Trials'],
    ARRAY['Lack of cold-pressed oil processing data at Kalaburagi block level'],
    'System'
  ),
  (
    'Sahbhagi Dhan', 'Gulbarga Deccan Dryland', 79.00,
    '105-day aerobic upland rice performs well in bunded red-loam depressions of Kalaburagi receiving >750 mm seasonal rainfall.',
    ARRAY['ICAR-IIRR Aerobic Rice Adaptation Notes'],
    ARRAY['Requires supplemental protective irrigation if July-August dry spell exceeds 18 days'],
    'System'
  ),

  -- Jaisalmer Thar Desert (Drought)
  (
    'DHBH-87', 'Jaisalmer Thar Desert', 94.00,
    'Specifically selected for hyper-arid conditions (<200 mm rainfall), combining 5/5 drought and 5/5 heat tolerance on deep desert sands.',
    ARRAY['ICAR-CAZRI Jodhpur', 'AICRP Pearl Millet Extreme Arid Trials'],
    ARRAY['Seed multiplication rate constraints under severe sandstorm burying'],
    'Expert'
  ),
  (
    'HHB-67 Improved', 'Jaisalmer Thar Desert', 95.00,
    '65-day lifecycle completes grain development using just 2-3 monsoon showers, making it the primary food-security cereal for Jaisalmer.',
    ARRAY['CCS HAU Hisar & RARI Durgapura Arid Zone Reports'],
    ARRAY['Requires community seed storage protection against khapra beetle in desert humidity shifts'],
    'Historical'
  ),

  -- Dhemaji Brahmaputra Floodplain (Flood)
  (
    'Lunishree', 'Dhemaji Brahmaputra Floodplain', 92.00,
    'Tall non-lodging stature and 5/5 flood tolerance withstand recurrent Brahmaputra flash floods and siltation in Dhemaji.',
    ARRAY['ICAR-NRRI Cuttack', 'Assam Agricultural University Flood-Prone Rice Trials'],
    ARRAY['Post-flood sand deposition recovery threshold (>15 cm silt)'],
    'Expert'
  ),
  (
    'Swarna-Sub1', 'Dhemaji Brahmaputra Floodplain', 94.50,
    'SUB1A gene enables survival under 14 days of complete submergence during July-August Brahmaputra flood pulses while preserving high yield.',
    ARRAY['IRRI-STRASA Assam Evaluation', 'ICAR-NRRI Submergence Trials'],
    ARRAY['Stagnant water exceeding 18 days or deep-water (>80 cm) conditions favor taller landraces'],
    'Expert'
  ),
  (
    'Meha', 'Dhemaji Brahmaputra Floodplain', 84.00,
    'Waterlogging-tolerant mungbean thrives in post-flood alluvial moisture of Dhemaji without pre-harvest sprouting.',
    ARRAY['AAU Jorhat Rice-Fallow Pulse Demonstration', 'ICAR-IIPR'],
    ARRAY['Optimum sowing date window following delayed October flood recession'],
    'System'
  ),

  -- Darbhanga Mithila Basin (Flood)
  (
    'Getu', 'Darbhanga Mithila Basin', 93.50,
    'Indigenous Mithila deep-water rice landrace capable of rapid internode elongation in Bagmati-Kamla flood basins.',
    ARRAY['NBPGR Eastern Region Landrace Registry', 'Dr. RPCAU Pusa Bihar Deepwater Trials'],
    ARRAY['Standardized nutrient response curves under zero-chemical cultivation'],
    'Historical'
  ),
  (
    'Swarna-Sub1', 'Darbhanga Mithila Basin', 95.00,
    'Widely validated across north Bihar flash-flood lowlands, regenerating rapidly once Bagmati floodwaters subside.',
    ARRAY['ICAR-RCER Patna', 'STRASA Bihar On-Farm Participatory Trials'],
    ARRAY['Bacterial leaf blight severity during unusually warm late-monsoon flooding'],
    'Expert'
  ),
  (
    'Jalpriya', 'Darbhanga Mithila Basin', 91.00,
    'Adapted to 50-100 cm stagnant chaur water depths in Darbhanga where dwarf submergence varieties cannot emerge.',
    ARRAY['ANDUAT Ayodhya', 'ICAR-IIRR Semi-Deep Water Rice Network'],
    ARRAY['Harvesting mechanization constraints in persistent muddy chaur lands'],
    'Expert'
  ),

  -- Alappuzha Kuttanad Wetlands (Flood)
  (
    'Pokkali', 'Alappuzha Kuttanad Wetlands', 96.00,
    '5/5 flood and 5/5 salinity tolerance align directly with Kuttanad below-sea-level submerged acid-sulfate and brackish tidal fields.',
    ARRAY['KAU RARS Kumarakom & Vyttila Research Station', 'NBPGR Thrissur'],
    ARRAY['Labor cost and bund breach vulnerability during extreme southwest monsoon surges'],
    'Historical'
  ),
  (
    'Aathira', 'Alappuzha Kuttanad Wetlands', 90.00,
    'High tolerance to iron toxicity, flooding, and brackish intrusion in Kuttanad''s kole and kayal rice ecosystems.',
    ARRAY['KAU Pattambi Varietal Recommendations for Kuttanad'],
    ARRAY['Brown planthopper outbreak dynamics under intensified double-cropping'],
    'Expert'
  ),
  (
    'Navara', 'Alappuzha Kuttanad Wetlands', 83.00,
    '75-day puncha/virippu medicinal rice fits between flood peaks in elevated garden-land fringes of Alappuzha.',
    ARRAY['NBPGR Thrissur Medicinal Rice Documentation'],
    ARRAY['Low grain yield ceiling requires premium GI-linked value chain pricing'],
    'Historical'
  ),

  -- East Champaran Gandak Basin (Flood)
  (
    'Jalpriya', 'East Champaran Gandak Basin', 93.00,
    'Thrives in Gandak floodplain depressions (50-100 cm stagnant water) with strong stems resisting lodging.',
    ARRAY['ICAR-IIRR Deepwater Coordinated Trials', 'BAU Sabour Floodplain Report'],
    ARRAY['Seed purity maintenance in farmer-saved seed chains across blocks'],
    'Expert'
  ),
  (
    'Kalanamak', 'East Champaran Gandak Basin', 89.50,
    'Adjacent Tarai agro-ecology and silty alluvial soils match Kalanamak''s native habitat, tolerating shallow flooding (4/5) with high market premium.',
    ARRAY['NBPGR Tarai Landrace Survey', 'ICAR-IIRR Aromatic Rice Compendium'],
    ARRAY['Lodging risk if nitrogen fertilizer exceeds traditional organic levels'],
    'Historical'
  ),
  (
    'Swarna-Sub1', 'East Champaran Gandak Basin', 92.50,
    'Provides reliable flood recovery in medium-lowland tracts prone to 10-14 day Gandak overflow.',
    ARRAY['ICAR-RCER Patna Flood-Resilient Rice Rollout'],
    ARRAY['Yield variability when submergence occurs at reproductive panicle-initiation stage'],
    'Expert'
  ),

  -- Morigaon Kopili-Brahmaputra Valley (Flood)
  (
    'Lunishree', 'Morigaon Kopili-Brahmaputra Valley', 94.00,
    'Native adaptation to Assam riverine floodplains delivers strong 5/5 submergence endurance and robust tillering post-flood.',
    ARRAY['AAU Jorhat Regional Agricultural Research Station Shillongani'],
    ARRAY['Grain shattering losses if harvesting is delayed past physiological maturity'],
    'Expert'
  ),
  (
    'Getu', 'Morigaon Kopili-Brahmaputra Valley', 88.50,
    'Long-duration deepwater rice tolerates prolonged Kopili river backwater stagnation in low-lying beels.',
    ARRAY['ICAR-NRRI Eastern Flooded Basin Germplasm Records'],
    ARRAY['Lack of updated molecular marker characterization for Assam-adapted Getu ecotypes'],
    'Historical'
  ),
  (
    'Meha', 'Morigaon Kopili-Brahmaputra Valley', 87.00,
    'Humid-adapted mungbean thrives in Morigaon''s post-flood rice-fallow residual moisture with strong MYMV resistance.',
    ARRAY['AAU Jorhat Pulse Adaptation Trials', 'ICAR-IIPR'],
    ARRAY['Pod-borer management protocols for organic smallholder plots'],
    'Expert'
  ),

  -- Bhavnagar Bhal Coastal Tract (Salinity)
  (
    'Gujarat Mustard-3', 'Bhavnagar Bhal Coastal Tract', 93.00,
    'High salinity (4/5), drought (4/5), and heat (4/5) tolerance match Bhavnagar''s brackish coastal black-saline soils.',
    ARRAY['SDAU Sardarkrushinagar', 'ICAR-CSSRI Bhal Coastal Salinity Trials'],
    ARRAY['Soil EC thresholds above 10 dS/m reduce stand establishment without gypsum amendment'],
    'Expert'
  ),
  (
    'Gujarat Bajra Hybrid-1', 'Bhavnagar Bhal Coastal Tract', 91.50,
    'Saurashtra-bred pearl millet withstands coastal salinity (3/5) and hot dry winds during grain filling.',
    ARRAY['JAU Jamnagar Pearl Millet Research Station'],
    ARRAY['Salt-spray leaf scorching frequency in immediate tidal zones (<2 km from coast)'],
    'Expert'
  ),
  (
    'KRL-210', 'Bhavnagar Bhal Coastal Tract', 88.00,
    '5/5 salt-tolerant bread wheat sustains yields in Bhavnagar''s Bhal region irrigated with moderately saline groundwater.',
    ARRAY['ICAR-CSSRI Karnal Multi-Location Salinity Trials'],
    ARRAY['Requires supplemental 1-2 winter irrigations compared to traditional Bhalia durum wheat'],
    'System'
  ),

  -- South 24 Parganas Sundarbans (Salinity)
  (
    'Pokkali', 'South 24 Parganas Sundarbans', 94.50,
    '5/5 salinity and 5/5 flood tolerance directly match tidal brackish inundation (EC 6-12 dS/m) across Sundarbans islands.',
    ARRAY['ICAR-CSSRI Canning Town Regional Research Station', 'Vrihi Sundarbans Trials'],
    ARRAY['Photoperiod sensitivity adjustments when shifting between 9 N and 22 N latitude'],
    'Expert'
  ),
  (
    'Lunishree', 'South 24 Parganas Sundarbans', 95.00,
    'Proven coastal saline-submergence performer in Canning Town trials, tolerating cyclonic saltwater ingress and deep stagnant water.',
    ARRAY['ICAR-CSSRI Canning Town', 'ICAR-NRRI Coastal Salinity Network'],
    ARRAY['Seed viability decline under high coastal monsoon storage humidity'],
    'Expert'
  ),
  (
    'Getu', 'South 24 Parganas Sundarbans', 91.00,
    'Traditional Bengal coastal/deepwater landrace tolerates 4/5 salinity and 5/5 waterlogging in embanked Sundarbans polders.',
    ARRAY['NBPGR Kolkata & Vrihi Folk Rice Documentation'],
    ARRAY['Quantitative yield stability across post-cyclone hyper-saline years (>12 dS/m)'],
    'Historical'
  ),

  -- Krishna Coastal Delta (Salinity)
  (
    'Aathira', 'Krishna Coastal Delta', 91.00,
    '4/5 salinity and 4/5 flood tolerance align with Krishna delta tail-end coastal paddy lands affected by seawater intrusion and cyclone submergence.',
    ARRAY['ICAR-IIRR AICRIP Coastal Saline Trials', 'ANGRAU Machilipatnam Rice Station'],
    ARRAY['Consumer preference shift toward fine-grain white rice vs red pericarp in local Andhra markets'],
    'Expert'
  ),
  (
    'Pokkali', 'Krishna Coastal Delta', 89.50,
    'Offers unmatched 5/5 salinity endurance for heavily salt-affected aquaculture-adjacent paddy belts in coastal Krishna.',
    ARRAY['ICAR-CSSRI & ICAR-IIRR Coastal Germplasm Exchange Reports'],
    ARRAY['Tall stature (>140 cm) increases lodging risk during November coastal cyclones'],
    'System'
  ),

  -- Ramanathapuram Coastal Belt (Salinity)
  (
    'CO-9', 'Ramanathapuram Coastal Belt', 89.00,
    '5/5 drought tolerance and red-sandy adaptation suit Ramanathapuram''s rain-fed coastal plains suffering concurrent salinity and moisture deficit.',
    ARRAY['TNAU Ramanathapuram Coastal Research Station', 'MSSRF Dryland Millet Program'],
    ARRAY['Tolerance limits under severely sodic tank-bed soils (pH >9.0)'],
    'Expert'
  ),
  (
    'Aathira', 'Ramanathapuram Coastal Belt', 88.00,
    '4/5 salinity and 4/5 flood endurance buffer coastal Ramanathapuram paddy tanks during northeast monsoon cyclonic deluges and brackish groundwater use.',
    ARRAY['TNAU Coastal Rice Screening Network', 'KAU Pattambi'],
    ARRAY['Performance under erratic tank-filling schedules (<60 days standing water)'],
    'System'
  ),

  -- Khulna Sundarbans Delta (Salinity)
  (
    'Lunishree', 'Khulna Sundarbans Delta', 95.50,
    '5/5 salinity and 5/5 flood resilience excel in Khulna''s estuarine tidal floodplains subjected to dry-season soil salinization and monsoon flooding.',
    ARRAY['ICAR-NRRI Coastal Salinity Trials', 'Sundarbans Transboundary Agroecology Studies'],
    ARRAY['Cross-border varietal registration and seed exchange protocol gaps'],
    'Expert'
  ),
  (
    'Pokkali', 'Khulna Sundarbans Delta', 94.00,
    'Ideal biological match for rice-shrimp rotational polders in Khulna experiencing 6-10 dS/m brackish water salinity.',
    ARRAY['ICAR-CSSRI Canning Town', 'KAU Pokkali Agroecosystem Studies'],
    ARRAY['Localized pest spectrum differences in transboundary estuarine ghers'],
    'Expert'
  ),

  -- Churu Arid Heat Belt (Heat)
  (
    'Raj-3765', 'Churu Arid Heat Belt', 93.50,
    '5/5 terminal heat tolerance and sandy soil affinity safeguard rabi wheat grain filling against early March hot loo winds in Churu.',
    ARRAY['RARI Durgapura Heat Tolerance Trials', 'ICAR-IIWBR'],
    ARRAY['Groundwater salinity escalation in deep tubewell-irrigated Churu pockets'],
    'Expert'
  ),
  (
    'CS-56', 'Churu Arid Heat Belt', 92.00,
    'Combines 5/5 drought, 5/5 salinity, and 4/5 heat tolerance for Churu''s arid mustard belt irrigated with brackish groundwater.',
    ARRAY['ICAR-CSSRI Karnal', 'ICAR-DRMR Bharatpur Arid Mustard Network'],
    ARRAY['Frost injury risk during rare January sub-zero cold waves in northern Churu'],
    'Expert'
  ),

  -- Banda Bundelkhand Plain (Heat)
  (
    'JTS-8', 'Banda Bundelkhand Plain', 94.00,
    'Bred in neighboring Tikamgarh (Bundelkhand), JTS-8 combines 5/5 heat tolerance and red-sandy/black soil adaptability for Banda''s scorching summers.',
    ARRAY['JNKVV Tikamgarh Bundelkhand Oilseed Trials', 'ICAR-IIOR'],
    ARRAY['Waterlogging sensitivity if rare intense July cloudbursts flood flat black soils'],
    'Expert'
  ),
  (
    'IPM-02-14', 'Banda Bundelkhand Plain', 93.00,
    '5/5 heat-tolerant mungbean sustains pollen fertility and pod set at 42 C in Bundelkhand''s post-rabi zaid and early kharif windows.',
    ARRAY['ICAR-IIPR Kanpur Bundelkhand Heat-Tolerant Pulse Mission'],
    ARRAY['Requires 2-3 life-saving irrigations during April-May peak heatwaves'],
    'Expert'
  ),
  (
    'C-306', 'Banda Bundelkhand Plain', 90.00,
    '5/5 drought tolerance and 4/5 heat resilience enable dependable rainfed wheat production on Bundelkhand''s moisture-retentive mar and kabar soils.',
    ARRAY['ICAR-IIWBR Central Zone Rainfed Wheat Archive'],
    ARRAY['Lower yield ceiling than irrigated semi-dwarfs where canal water is assured'],
    'Historical'
  ),

  -- Wardha Vidarbha Basin (Heat)
  (
    'JTS-8', 'Wardha Vidarbha Basin', 90.50,
    '5/5 heat and 4/5 drought resilience suit Wardha''s hot semi-arid Vertisol plains, offering a low-risk oilseed alternative to cotton.',
    ARRAY['ICAR-IIOR Vidarbha Dryland Sesame Evaluation'],
    ARRAY['Market price volatility compared to MSP-supported soybean and cotton'],
    'System'
  ),
  (
    'IPM-02-14', 'Wardha Vidarbha Basin', 89.00,
    '64-day heat-tolerant mungbean fits Wardha''s early monsoon and summer heat windows with strong MYMV resistance on black cotton soils.',
    ARRAY['ICAR-IIPR & PDKV Akola Pulse Agronomy Reports'],
    ARRAY['Pod-shattering losses if pre-monsoon showers hit mature summer pods'],
    'Expert'
  ),

  -- Bikaner Northern Thar (Heat)
  (
    'DHBH-87', 'Bikaner Northern Thar', 95.00,
    '5/5 heat and 5/5 drought tolerance preserve seed set in Bikaner''s extreme summer canopy heat (>45 C) on desert sandy soils.',
    ARRAY['ICAR-CAZRI & SKRAU Bikaner Arid Research Trials'],
    ARRAY['Bird damage concentration on isolated early-maturing millet plots'],
    'Expert'
  ),
  (
    'KRL-210', 'Bikaner Northern Thar', 88.50,
    '5/5 salinity and 4/5 heat tolerance support wheat cultivation in Indira Gandhi Canal command areas of Bikaner suffering secondary waterlogging-salinity.',
    ARRAY['ICAR-CSSRI Canal Command Salinity Rehabilitation Trials'],
    ARRAY['Late-sown heat penalty if sowing is delayed past November 25'],
    'Expert'
  ),

  -- Leh Cold Desert (Cold)
  (
    'VL Gehun 907', 'Leh Cold Desert', 87.00,
    '5/5 cold tolerance and 4/5 drought endurance fit Leh''s high-altitude arid snowmelt-irrigated terraces (34 N, 102 mm rainfall).',
    ARRAY['ICAR-VPKAS Almora', 'DIHAR-DRDO Leh High-Altitude Crop Adaptation Notes'],
    ARRAY['Extreme altitude (>3300 m) may extend maturity beyond Leh''s 140-day frost-free window in upper valleys'],
    'System'
  ),
  (
    'VL Mandua 352', 'Leh Cold Desert', 82.50,
    '98-day cold-hardy short-duration millet matures within Ladakh''s brief summer growing window under low snowmelt water availability.',
    ARRAY['ICAR-VPKAS Hill Millets Catalog'],
    ARRAY['Limited farmer familiarity and threshing equipment in Leh district'],
    'System'
  ),

  -- Shimla Mid-Himalayan Hills (Cold)
  (
    'VL Gehun 907', 'Shimla Mid-Himalayan Hills', 96.00,
    'Specifically bred for Northern Hills Zone rainfed terraces (1000-2200 m), delivering 5/5 cold tolerance and complete stripe-rust resistance.',
    ARRAY['ICAR-VPKAS Almora', 'CSK HPKV Palampur & Shimla Hill Wheat Trials'],
    ARRAY['Requires timely October sowing to capture residual monsoon soil moisture'],
    'Expert'
  ),
  (
    'VL Mandua 352', 'Shimla Mid-Himalayan Hills', 93.00,
    '5/5 cold and 4/5 drought tolerance align with Shimla''s rainfed kharif mountain slopes, maturing cleanly before early October frost.',
    ARRAY['ICAR-VPKAS & ICAR-IIMR Himalayan Small Millets Network'],
    ARRAY['Monkey and wild boar crop raiding intensity on outer hill terraces'],
    'Expert'
  ),

  -- Srinagar Kashmir Valley (Cold)
  (
    'Shalimar Rice-1', 'Srinagar Kashmir Valley', 97.00,
    'Developed by SKUAST-Kashmir specifically for Srinagar and valley wetlands (1500-1850 m), offering 5/5 cold tolerance and blast resistance.',
    ARRAY['SKUAST-Kashmir MRCFC Khudwani', 'ICAR-IIRR Temperate Rice Trials'],
    ARRAY['Grain sterility risk if cold spells (<10 C) coincide with booting above 1900 m'],
    'Expert'
  ),
  (
    'VL Gehun 907', 'Srinagar Kashmir Valley', 91.50,
    '5/5 cold tolerance withstands sub-zero Kashmir winter snow cover and delivers high-zinc, rust-resistant wheat on Karewa uplands.',
    ARRAY['ICAR-IIWBR Northern Hills Zone Coordinated Trials', 'SKUAST-K'],
    ARRAY['Optimal drainage management in low-lying clay-loam valley basins'],
    'Expert'
  )
)
INSERT INTO public.variety_region_matches (
  id, variety_id, region_id, suitability_score, match_reasoning,
  evidence_sources, data_gaps, recommended_by
)
SELECT
  gen_random_uuid(),
  v.id,
  r.id,
  m.suitability_score,
  m.match_reasoning,
  m.evidence_sources,
  m.data_gaps,
  m.recommended_by
FROM match_specs m
JOIN public.crop_varieties v ON v.name = m.variety_name
JOIN public.climate_regions r ON r.name = m.region_name;

-- ============================================================================
-- 4. SEED BANKS (12 National, Institutional, and Community Seed Banks)
-- ============================================================================

INSERT INTO public.seed_banks (
  id, name, organization, state, district, latitude, longitude,
  varieties_count, contact_info, website
) VALUES
(
  gen_random_uuid(),
  'NBPGR National Gene Bank',
  'ICAR-National Bureau of Plant Genetic Resources',
  'Delhi',
  'New Delhi',
  28.630000, 77.170000,
  471500,
  'director.nbpgr@icar.gov.in | +91-11-25843697 | Pusa Campus, New Delhi 110012',
  'https://www.nbpgr.ernet.in'
),
(
  gen_random_uuid(),
  'ICAR-IIRR Rice Germplasm Repository',
  'ICAR-Indian Institute of Rice Research',
  'Telangana',
  'Hyderabad',
  17.320000, 78.400000,
  18500,
  'director.iirr@icar.gov.in | +91-40-24591218 | Rajendranagar, Hyderabad 500030',
  'https://www.icar-iirr.org'
),
(
  gen_random_uuid(),
  'ICAR-IARI Crop Germplasm Center',
  'ICAR-Indian Agricultural Research Institute',
  'Delhi',
  'New Delhi',
  28.630000, 77.150000,
  24000,
  'director@iari.res.in | +91-11-25843375 | Pusa, New Delhi 110012',
  'https://www.iari.res.in'
),
(
  gen_random_uuid(),
  'ICAR-IIMR Millet Gene Bank',
  'ICAR-Indian Institute of Millets Research',
  'Telangana',
  'Hyderabad',
  17.370000, 78.490000,
  16200,
  'director.millets@icar.gov.in | +91-40-24599300 | Rajendranagar, Hyderabad 500030',
  'https://www.millets.res.in'
),
(
  gen_random_uuid(),
  'MSSRF Community Seed Bank Network',
  'M. S. Swaminathan Research Foundation',
  'Tamil Nadu',
  'Chennai',
  13.000000, 80.240000,
  1450,
  'info@mssrf.res.in | +91-44-22541229 | Taramani Institutional Area, Chennai 600113',
  'https://www.mssrf.org'
),
(
  gen_random_uuid(),
  'Navdanya Seed Bank (Bija Vidyapeeth)',
  'Navdanya Trust',
  'Uttarakhand',
  'Dehradun',
  30.320000, 78.030000,
  4000,
  'navdanya@gmail.com | +91-135-2693025 | Ramgarh-Sheeshambara, Dehradun 248007',
  'https://www.navdanya.org'
),
(
  gen_random_uuid(),
  'Deccan Development Society Community Gene Fund',
  'Deccan Development Society (DDS)',
  'Telangana',
  'Sangareddy',
  17.900000, 77.600000,
  85,
  'ddspastapur@gmail.com | Pastapur Village, Zaheerabad, Sangareddy 502220',
  'https://www.ddsindia.com'
),
(
  gen_random_uuid(),
  'Beej Bachao Andolan Seed Archive',
  'Beej Bachao Andolan (Save the Seeds Movement)',
  'Uttarakhand',
  'Tehri Garhwal',
  30.390000, 78.480000,
  350,
  'beejbachao@gmail.com | Nagani / Jardhargaon, Tehri Garhwal 249175',
  'https://beejbachaoandolan.org'
),
(
  gen_random_uuid(),
  'NBPGR Regional Station Thrissur',
  'ICAR-NBPGR Regional Station',
  'Kerala',
  'Thrissur',
  10.520000, 76.210000,
  11200,
  'oic.thrissur@icar.gov.in | +91-487-2370499 | Vellanikkara, Thrissur 680656',
  'https://www.nbpgr.ernet.in'
),
(
  gen_random_uuid(),
  'NBPGR Regional Station Jodhpur',
  'ICAR-NBPGR Regional Station (Arid Zone)',
  'Rajasthan',
  'Jodhpur',
  26.290000, 73.020000,
  26500,
  'oic.jodhpur@icar.gov.in | +91-291-2740385 | CAZRI Campus, Jodhpur 342003',
  'https://www.nbpgr.ernet.in'
),
(
  gen_random_uuid(),
  'Green Foundation Community Seed Bank',
  'GREEN Foundation',
  'Karnataka',
  'Bengaluru',
  12.970000, 77.590000,
  640,
  'info@greenconserve.com | +91-80-26430113 | Thally Road / Bengaluru Rural, Karnataka',
  'https://www.greenconserve.com'
),
(
  gen_random_uuid(),
  'Vrihi Folk Rice Seed Bank',
  'Centre for Interdisciplinary Studies (Vrihi)',
  'West Bengal',
  'Bankura',
  23.230000, 87.070000,
  1380,
  'vrihi.rice@gmail.com | Basudha Agroecology Farm, Bishnupur, Bankura 722122',
  'https://www.cintdis.org/vrihi'
);

COMMIT;
