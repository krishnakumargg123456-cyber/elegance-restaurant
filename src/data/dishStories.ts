import type { EleganceDish } from '../types/elegance';

export interface DishStep {
  title: string;
  detail: string;
}

export interface DishCulinaryStory {
  famousFrom: string;
  regionTag: string;
  heritageStory: string;
  cookingMethod: string;
  aromaNotes: string;
  textureNotes: string;
  spiceCharacter: string;
  howItIsMade: DishStep[];
  bestServedWith: string;
  chefSecret: string;
}

export const DISH_STORIES_BY_ID: Record<string, DishCulinaryStory> = {
  item_rb_paneer: {
    famousFrom: 'Amritsar & Old Delhi · Royal Punjab Clay Tandoor Tradition',
    regionTag: 'North India',
    heritageStory:
      'Born along the historic tandoor streets of undivided Punjab and perfected in Old Delhi, Paneer Tikka became India’s most celebrated vegetarian grill by replacing slow stewing with fierce charcoal sear and aromatic yogurt marinades.',
    cookingMethod: '450°C Charcoal Clay Tandoor & Mustard Oil Marinade',
    aromaNotes: 'Roasted ajwain, smoky kasuri methi, charred bell pepper',
    textureNotes: 'Crisp blistered edges with a pillowy malai paneer centre',
    spiceCharacter: 'Warming, smoky Kashmiri chilli with tangy chaat lift',
    howItIsMade: [
      {
        title: 'Hung Curd & Roasted Besan Marinade',
        detail:
          'Fresh malai paneer cubes are coated in thick strained yogurt whipped with stone-ground Kashmiri red chilli, roasted gram flour, ginger-garlic paste, and toasted carom seeds.',
      },
      {
        title: 'Mustard Oil Dhungar & Resting',
        detail:
          'Smoking hot kachi ghani mustard oil is poured directly into the marinade to unlock warm pungency, then rested for 4 hours with crisp red onions and bell peppers.',
      },
      {
        title: 'High-Heat Clay Tandoor Sear',
        detail:
          'Skewered on hand-forged iron rods and lowered into glowing babul wood embers inside a seasoned clay tandoor until the corners caramelize.',
      },
      {
        title: 'Butter Basting & Chaat Finish',
        detail:
          'Brushed with cultured white butter, dusted with house black-salt chaat masala, and served sizzling beside heirloom mint-coriander chutney.',
      },
    ],
    bestServedWith: 'Mint-coriander chutney, laccha pyaaz rings, and a chilled Kokum Mint Cooler.',
    chefSecret:
      'We press our house paneer under granite slabs for just 35 minutes so it stays cloud-soft inside while holding crisp char marks on the skewer.',
  },

  item_el_dal_makhani: {
    famousFrom: 'Daryaganj, Old Delhi · Post-1947 Punjabi Dhaba Heritage',
    regionTag: 'Old Delhi',
    heritageStory:
      'Originated in Peshawar and immortalized at Daryaganj’s iconic kitchens in 1947, Dal Makhani elevated humble whole black urad lentils into a velvet royal centrepiece by simmering them overnight over dying tandoor coals.',
    cookingMethod: '18-Hour Slow Simmer on Dying Charcoal Embers',
    aromaNotes: 'Toasted kasuri methi, sweet tomato-ginger, cultured makhan',
    textureNotes: 'Velvety glossy gravy with tender intact urad pearls',
    spiceCharacter: 'Mild, deeply comforting warmth with zero harsh heat',
    howItIsMade: [
      {
        title: '24-Hour Soak & Gentle Rubbing',
        detail:
          'Whole black urad lentils are soaked overnight and hand-rubbed cleanly to remove bitterness while keeping the dark mineral-rich skins intact.',
      },
      {
        title: '18-Hour Charcoal Slow Simmer',
        detail:
          'The lentils simmer overnight in a heavy copper-bottomed lagan over dying tandoor embers until their natural starches thicken the broth into silk.',
      },
      {
        title: 'San Marzano & Kashmiri Chilli Bhuna',
        detail:
          'Vine-ripened tomato puree, pounded ginger, and Kashmiri degi mirch are slow-roasted in white butter before folding gently into the dal.',
      },
      {
        title: 'Koyle Ka Dhungar & Cream Swirl',
        detail:
          'Finished with hand-crushed roasted fenugreek leaves, pure buffalo cream, and a brief live-charcoal ghee smoke seal.',
      },
    ],
    bestServedWith: 'Chur-Chur Butter Garlic Naan basket, flaky laccha paratha, or steamed jeera rice.',
    chefSecret:
      'No onion and no excess garam masala—just patience, slow copper heat, and fresh white makhan added in three separate stages.',
  },

  item_el_dum_biryani: {
    famousFrom: 'Hyderabad & Lucknow · Nizam & Awadhi Royal Dum Kitchens',
    regionTag: 'Deccan & Awadh',
    heritageStory:
      'Tracing its lineage from Mughal imperial banquets to the royal kitchens of the Nizams of Hyderabad, Dum Biryani locks fragrant long-grain basmati rice, spiced meat, and saffron milk under wheat dough so every steam molecule perfumes the grain.',
    cookingMethod: 'Kacchi-Style Copper Handi Sealed with Dough (Dum Pukht)',
    aromaNotes: 'Saffron strands, rose water, fried birista & shahi jeera',
    textureNotes: 'Fluffy, separate saffron-gold grains & fork-tender meat',
    spiceCharacter: 'Layered royal warmth—cardamom, mace, cloves & mint',
    howItIsMade: [
      {
        title: 'Saffron, Yogurt & Birista Marination',
        detail:
          'Prime cuts are marinated for 6 hours with hung curd, crisp golden fried onions, fresh pudina, coriander, ginger-garlic, and whole garam masala.',
      },
      {
        title: '70% Par-Boiled Aged Basmati',
        detail:
          'Two-year aged Dehraduni basmati rice is simmered in spiced stock scented with bay leaf, black cardamom, and star anise until 70% cooked.',
      },
      {
        title: 'Copper Handi Layering & Saffron Milk',
        detail:
          'Rice and marinated base are layered inside a brass/copper handi, drizzled with warm Kashmiri saffron milk, kewra, and clarified cow ghee.',
      },
      {
        title: 'Atta Dough Dum Seal',
        detail:
          'The lid is sealed tight with whole-wheat dough and rested over glowing coals above and below so the biryani finishes in its own aromatic steam.',
      },
    ],
    bestServedWith: 'Burhani roasted-garlic raita, peanut mirchi ka salan, and chilled mango kesar lassi.',
    chefSecret:
      'Always slice the biryani vertically from edge to centre with a flat spoon so white, gold, and saffron grains land together on your plate.',
  },

  item_el_butter_chicken: {
    famousFrom: 'Moti Mahal, Old Delhi · 1950s Tandoor Culinary Landmark',
    regionTag: 'Old Delhi',
    heritageStory:
      'Invented in Old Delhi when leftover tandoori chicken was rescued in a velvety tomato-butter cauldron, Murgh Makhani became India’s global culinary ambassador for smoky-sweet balance.',
    cookingMethod: 'Tandoor-Charred Tikka Folded into Strained Makhani Satin',
    aromaNotes: 'Smoked tandoor chicken, cardamom, toasted fenugreek leaf',
    textureNotes: 'Silky, double-strained coral-amber gravy & juicy morsels',
    spiceCharacter: 'Gentle tangy tomato richness balanced by honeyed butter',
    howItIsMade: [
      {
        title: 'Charcoal Tandoori Chicken Tikka',
        detail:
          'Boneless chicken thighs are marinated twice in lemon-chilli and spiced hung curd, then roasted in our 450°C clay tandoor for smoky blistered edges.',
      },
      {
        title: 'Silky Tomato, Cashew & Melon-Seed Base',
        detail:
          'Sweet Roma tomatoes are simmered with ginger, green cardamom, Kashmiri chilli, and soaked cashews until completely collapsed.',
      },
      {
        title: 'Double Chinois Straining',
        detail:
          'The sauce is blended and pressed twice through a fine mesh sieve to achieve signature restaurant satin smoothness.',
      },
      {
        title: 'Makhan Glaze & Kasuri Methi',
        detail:
          'Tandoori chicken pieces simmer gently in the makhani gravy with white butter, a touch of forest honey, and palm-rubbed kasuri methi.',
      },
    ],
    bestServedWith: 'Garlic butter naan, pickled pearl onions, and mint chutney.',
    chefSecret:
      'Resting the chicken on the bone-in tandoor embers lets drippings perfume the fire before the juicy morsels ever touch the gravy.',
  },

  item_el_tandoori_platter: {
    famousFrom: 'Peshawar Frontier & Amritsar · Royal Shahi Tandoor Guild',
    regionTag: 'Punjab & Frontier',
    heritageStory:
      'Inspired by the grand banquet platters of Frontier tandoors and Amritsar’s master grillers, this platter unites four distinct marinades on a single sizzling cast-iron ember bed.',
    cookingMethod: 'Multi-Stage Skewered Charcoal Grilling in Clay Tandoor',
    aromaNotes: 'Black pepper, saffron cream, charred mint & smoky ghee',
    textureNotes: 'Juicy Seekh, velvety Malai Tikka & crisp Tandoori Prawns',
    spiceCharacter: 'Four distinct notes: smoky red, peppery white, herbed green & coastal heat',
    howItIsMade: [
      {
        title: 'Four Artisan Marinades',
        detail:
          'Chicken receives smoky Kashmiri mirch, malai morsels rest in saffron cream-cheese, lamb mince is kneaded with crushed coriander, and jumbo prawns take ajwain-lime.',
      },
      {
        title: 'Hand-Skewered Fire Precision',
        detail:
          'Each skewer is timed individually inside the clay tandoor—quick sear for prawns, gentle rotation for delicate seekh kebabs.',
      },
      {
        title: 'Ghee Basting Mid-Roast',
        detail:
          'Halfway through roasting, each skewer is lifted briefly to the air, brushed with clarified butter, and dropped back for lacquered caramelization.',
      },
      {
        title: 'Sizzling Cast-Iron Presentation',
        detail:
          'Plated over caramelized onion-cabbage ribbons with pickled radishes, roasted garlic labneh, and crushed pomegranate mint chutney.',
      },
    ],
    bestServedWith: 'Roomali roti, laccha onions tossed in sumac-chaat masala, and fresh lime wedges.',
    chefSecret:
      'Every protein in this platter enters the tandoor at a different minute so all four hit your table steaming hot simultaneously.',
  },

  item_el_palak_paneer: {
    famousFrom: 'Punjab & Northern Hearth Homes · Winter Sarso-Palak Tradition',
    regionTag: 'Punjab',
    heritageStory:
      'A vibrant Punjabi classic celebrating iron-rich winter baby spinach tempered with sizzling golden garlic and velvety homemade paneer cubes.',
    cookingMethod: 'Ice-Shocked Spinach Velouté with Double Garlic Tadka',
    aromaNotes: 'Crisp fried garlic, toasted cumin, warm nutmeg & ghee',
    textureNotes: 'Vibrant emerald silk punctuated by soft golden paneer',
    spiceCharacter: 'Earthy, garlicky & gently warming with cracked black pepper',
    howItIsMade: [
      {
        title: 'Blanch & Ice-Bath Shock',
        detail:
          'Tender baby palak leaves and fresh bathua greens are blanched for 45 seconds and plunged straight into ice water to lock in bright emerald colour.',
      },
      {
        title: 'Stone-Ground Masala Bhuna',
        detail:
          'Finely diced onions, green chillies, ginger, and grated nutmeg are sautéed in desi cow ghee until sweet and golden.',
      },
      {
        title: 'Velvet Puree Folding',
        detail:
          'Course-ground emerald puree is folded into the masala over low heat so the greens stay bright and aromatic rather than over-stewed.',
      },
      {
        title: 'Crisp Lasooni Ghee Tadka',
        detail:
          'Seared paneer cubes bathe in the gravy before a final spoonful of crackling burnt garlic, dried red chilli, and cumin ghee crowns the bowl.',
      },
    ],
    bestServedWith: 'Tandoori makki-wheat roti, jeera rice, or garlic butter naan.',
    chefSecret:
      'Adding a pinch of fenugreek leaves and finishing with cold cream off the flame prevents bitterness and creates jewel-green sheen.',
  },

  item_el_rogan_josh: {
    famousFrom: 'Srinagar, Kashmir · Iconic 36-Course Kashmiri Wazwan',
    regionTag: 'Kashmir',
    heritageStory:
      'Brought to the Kashmir Valley centuries ago and refined by royal Wazas (master chefs), Rogan Josh derives its name from "Rogan" (clarified ghee/oil) and "Josh" (intense heat/passion), glowing deep ruby-red naturally from Kashmiri chillies and alkanet root.',
    cookingMethod: 'Brass Deg Slow-Braise with Kashmiri Mirch & Fennel',
    aromaNotes: 'Black cardamom, saunf (fennel), dried ginger & kesar',
    textureNotes: 'Glossy crimson oil-kissed sauce & fall-off-the-bone mutton',
    spiceCharacter: 'Aromatic spice depth with fruity warmth, never fiery harshness',
    howItIsMade: [
      {
        title: 'Mustard Oil & Whole Spice Blooming',
        detail:
          'Pure mustard oil is smoked and tempered with black cardamom, cloves, cassia bark, and shahi jeera without a trace of onion or tomato.',
      },
      {
        title: 'Yogurt, Saunf & Dry Ginger Braise',
        detail:
          'Bone-in lamb shoulder sears patiently with beaten yogurt, freshly pounded fennel powder, and Kashmiri sonth (dry ginger) until deep amber.',
      },
      {
        title: 'Deghi Mirch & Ratan Jot Infusion',
        detail:
          'Stemmed whole Kashmiri chillies are ground to a velvety paste and bloomed in hot ghee infused with ratan jot for authentic ruby colour.',
      },
      {
        title: 'Saffron Slow Simmer',
        detail:
          'Simmered covered until marrow enriches the sauce and topped with steeped Pampore saffron strands.',
      },
    ],
    bestServedWith: 'Fragrant steamed Kashmiri basmati rice or crisp sheermal / garlic naan.',
    chefSecret:
      'Authentic Wazwan Rogan Josh uses zero onion and zero tomato—its body comes purely from whisked yogurt, saunf, and bone marrow.',
  },

  item_el_masala_dosa: {
    famousFrom: 'Udupi & Bengaluru, Karnataka · Coastal Temple-Town Tiffin',
    regionTag: 'South India',
    heritageStory:
      'Born in the temple kitchens of coastal Udupi and perfected along Bengaluru’s bustling darshinis, Mysore-Udupi Masala Dosa marries probiotic fermented batter with pure A2 cow ghee and spiced golden potato palya.',
    cookingMethod: '24-Hour Natural Fermentation & Cast-Iron Tawa Crisp Roast',
    aromaNotes: 'Clarified cow ghee, crackled mustard seeds & curry leaves',
    textureNotes: 'Glass-crisp lacy caramelized cone with soft fluffy interior',
    spiceCharacter: 'Savory-tangy sambar warmth, nutty coconut & gentle chilli',
    howItIsMade: [
      {
        title: 'Stone-Ground Overnight Fermentation',
        detail:
          'Sona masoori rice, skinned urad dal, soaked poha, and fenugreek seeds are wet-ground cool in granite grinders and fermented 18 hours naturally.',
      },
      {
        title: 'Turmeric Potato Bhaji Tempering',
        detail:
          'Mustard seeds, urad dal, chana dal, green chillies, and fresh curry leaves crackle in ghee before folding smashed yellow potatoes and sweet onions.',
      },
      {
        title: 'Cast-Iron Ghee Swirl',
        detail:
          'Ladled in a spiral onto a seasoned heavy cast-iron griddle, brushed generously with melted cow ghee until deep mahogany crisp.',
      },
      {
        title: 'Trio Chutney & Drumstick Sambar',
        detail:
          'Rolled around warm spiced potato palya and served beside freshly ground white coconut chutney, roasted tomato-garlic kara chutney, and tamarind sambar.',
      },
    ],
    bestServedWith: 'Freshly whipped coconut chutney, fiery red garlic chutney, and hot drumstick sambar.',
    chefSecret:
      'Adding a handful of soaked flattened poha and fenugreek to the stone grinder gives the dosa its iconic golden crunch and delicate tang.',
  },

  item_el_kadai_paneer: {
    famousFrom: 'Peshawar & Delhi · Roadside Iron-Wok Highway Dhaba Classic',
    regionTag: 'North India',
    heritageStory:
      'Named after the heavy thick-bottomed iron wok ("kadai") used by highway chefs across North India, Kadai Paneer bursts with freshly dry-roasted coriander seeds and whole red chillies crushed coarsely in a mortar.',
    cookingMethod: 'High-Flame Iron Kadai Flash-Toss with Fresh Kadai Masala',
    aromaNotes: 'Toasted coriander seeds, crushed peppercorn & seared capsicum',
    textureNotes: 'Chunks of paneer, crisp-tender onions & thick rustic masala',
    spiceCharacter: 'Bold, coarse-ground aromatic heat with bright tomato tang',
    howItIsMade: [
      {
        title: 'Dry-Roasted Mortar Kadai Masala',
        detail:
          'Whole coriander seeds, cumin, black peppercorns, and Kashmiri red chillies are toasted on iron until crackling, then crushed coarsely—never powdered.',
      },
      {
        title: 'Blazing Onion-Tomato Bhuna',
        detail:
          'Ginger juliennes and ripe tomatoes reduce rapidly in sizzling ghee until oil separates cleanly.',
      },
      {
        title: 'High-Flame Pepper & Paneer Toss',
        detail:
          'Diamond-cut green and red capsicum petals, onion shells, and fresh paneer batons hit the wok on high heat to retain bite.',
      },
      {
        title: 'Sizzling Skillet Finish',
        detail:
          'Tossed with crushed kadai masala, kasuri methi, and ginger matchsticks, arriving bubbling on a cast-iron skillet.',
      },
    ],
    bestServedWith: 'Butter garlic naan, missi roti, or crisp tandoori kulcha.',
    chefSecret:
      'The magic is freshly cracked dhania (coriander seeds) added in the last 60 seconds so its citrusy oils never turn bitter.',
  },

  item_el_subz_biryani: {
    famousFrom: 'Lucknow, Uttar Pradesh · Vegetarian Awadhi Tehri & Dum Guild',
    regionTag: 'Lucknow',
    heritageStory:
      'Crafted in the vegetarian royal traditions of Awadh, Subz Tarkari Dum Biryani layers seasonal garden vegetables, paneer batons, and golden cashews inside fragrant kewra-perfumed basmati steamed under a dough seal.',
    cookingMethod: 'Brass Handi Sealed Dum Steam with Saffron & Rose Water',
    aromaNotes: 'Kewra petals, golden cashews, fried onions & saffron',
    textureNotes: 'Light airy long-grain rice with crisp-tender garden medley',
    spiceCharacter: 'Floral, fragrant & delicately spiced with green cardamom',
    howItIsMade: [
      {
        title: 'Spiced Garden Vegetable Yakhni',
        detail:
          'Baby potatoes, cauliflower florets, carrots, French beans, and marinated paneer are lightly browned with mint and saffron yogurt.',
      },
      {
        title: 'Saffron & Kewra Infused Rice',
        detail:
          'Aged basmati is cooked in whole-spice stock until slender and elongated, then steeped with Pampore saffron milk and Lucknowi rose water.',
      },
      {
        title: 'Ghee, Birista & Dry Fruit Layering',
        detail:
          'Alternating strata of vegetables, rice, ghee-roasted cashews, golden raisins, and crisp caramelized onions fill the heavy handi.',
      },
      {
        title: 'Slow Ember Dum Rest',
        detail:
          'Sealed under wheat dough for 25 minutes over gentle charcoal embers so every vegetable absorbs floral steam.',
      },
    ],
    bestServedWith: 'Cool cucumber-mint boondi raita and slow-simmered mirchi ka salan.',
    chefSecret:
      'We crisp-fry the onions at low heat and drain them early so they carry sweet caramelization without any burnt edge.',
  },

  item_el_garlic_naan: {
    famousFrom: 'Amritsar & Old Delhi · Artisan Tandoori Bread Oven',
    regionTag: 'Punjab & Delhi',
    heritageStory:
      'No North Indian feast is complete without hand-stretched flatbreads slapped straight onto the scorching clay walls of an authentic charcoal tandoor and pulled out bubbling with cultured butter and roasted garlic.',
    cookingMethod: 'Hand-Stretched Milk Dough Baked on Vertical Tandoor Clay Wall',
    aromaNotes: 'Charred garlic cloves, fresh cilantro & bubbling salted butter',
    textureNotes: 'Flaky crisp blistered bottom with pillowy airy crumb',
    spiceCharacter: 'Savory, buttery & toasted-garlic forward',
    howItIsMade: [
      {
        title: 'Yogurt & Milk Slow Dough Fermentation',
        detail:
          'Fine flour kneaded with warm milk, fresh curd, a pinch of sugar, and ghee is rested 5 hours for natural elasticity and honeycomb bubbles.',
      },
      {
        title: 'Hand-Clapping & Garlic Press',
        detail:
          'Each dough ball is stretched into an artisanal teardrop, pressed with minced raw garlic, kalonji (nigella) seeds, and chopped coriander.',
      },
      {
        title: 'Gaddi Slap onto 450°C Clay Wall',
        detail:
          'Dampened slightly on the reverse and slapped squarely onto the glowing clay tandoor wall where radiant charcoal puffs it in 90 seconds.',
      },
      {
        title: 'Chur-Chur Butter Glaze',
        detail:
          'Hooked out crisp, brushed with whipped garlic butter, and served piping hot alongside flaky multi-layered laccha parathas.',
      },
    ],
    bestServedWith: '18-Hour Dal Makhani, Old-Delhi Butter Chicken, or Kashmiri Rogan Josh.',
    chefSecret:
      'Never use a rolling pin alone—stretching gently by hand keeps tiny air pockets alive so the naan blisters unevenly and stays tender.',
  },

  item_el_maharaja_thali: {
    famousFrom: 'Jaipur, Udaipur & Bikaner · Royal Rajputana Banquet Platter',
    regionTag: 'Royal India',
    heritageStory:
      'Inspired by the ceremonial silver platters served in royal Rajputana palaces, the Maharaja Thali honors Ayurveda’s "Shad Rasa"—balancing sweet, sour, salty, pungent, bitter, and astringent flavours in one grand dining ritual.',
    cookingMethod: 'Six Synchronized Traditional Kitchen Disciplines on Brass Platter',
    aromaNotes: 'Ghee, kesar saffron, smoky charcoal, mint & cardamom',
    textureNotes: 'Crisp papad, smoky paneer, velvety dal, flaky bread & chilled dessert',
    spiceCharacter: 'Complete spectrum from fiery pickled mango to cool saffron curd',
    howItIsMade: [
      {
        title: 'Tandoori Starters & Royal Mains',
        detail:
          'Paneer Tikka Masala, 18-Hour Dal Makhani, Kadai Subz, and Saffron Pulao are prepared in dedicated kitchen sections simultaneously.',
      },
      {
        title: 'Assorted Tandoori Breads',
        detail:
          'Piping hot butter garlic naan and crisp multi-layered laccha paratha come straight off the clay tandoor wall.',
      },
      {
        title: 'Chutneys, Pickle & Boondi Raita',
        detail:
          'Cool roasted-cumin raita, stone-ground mint chutney, heirloom mango pickle, and roasted masala papad balance the palate.',
      },
      {
        title: 'Royal Sweet Finale',
        detail:
          'Crowned in the center with warm Pistachio Saffron Rasmalai or saffron gulab jamun on a hammered katori.',
      },
    ],
    bestServedWith: 'Alphonso Mango & Kesar Lassi or a cool Masala Chaas.',
    chefSecret:
      'Begin with a bite of spiced papad and dal, move through rich paneer mains, and end with saffron dessert—the traditional sequence unlocks every flavour.',
  },

  item_el_gulab_jamun: {
    famousFrom: 'Mughal Imperial Courts & Kolkata Halwai Guilds · Classic Mithai',
    regionTag: 'Pan-India Heritage',
    heritageStory:
      'Evolving from Persian sweet dumplings ("Luqmat al-Qadi") into India’s most beloved celebration dessert in royal Mughal kitchens, Gulab Jamun draws its name from rosewater-scented sugar syrup ("Gulab") and deep-caramelized berry look ("Jamun").',
    cookingMethod: 'Slow-Simmered Khoya Pearls Poached in Rose-Cardamom Syrup & Chilled Rabri',
    aromaNotes: 'Rosewater petals, cracked green cardamom & saffron strands',
    textureNotes: 'Melt-in-mouth porous khoya core with silky reduced-milk rabri',
    spiceCharacter: 'Floral honeyed warmth without cloying sweetness',
    howItIsMade: [
      {
        title: 'Fresh Milk Khoya & Chenna Kneading',
        detail:
          'Full-fat buffalo milk is slow-reduced for 3 hours into grainy danedar khoya, then kneaded silky smooth with fresh paneer chenna and cardamom.',
      },
      {
        title: 'Low-Temperature Desi Ghee Frying',
        detail:
          'Hand-rolled crack-free spheres are poached slowly in pure warm ghee, gently swirled until deeply caramelized chestnut-brown all through.',
      },
      {
        title: 'Saffron Rose Syrup Soak',
        detail:
          'Warm spheres plunge directly into warm one-string sugar syrup infused with Kannauj rose water, Pampore saffron, and crushed cardamom pods.',
      },
      {
        title: 'Lachha Rabri & Pistachio Crown',
        detail:
          'Served warm over thick chilled clotted-cream rabri and showered with Iranian green pistachios and edible silver leaf.',
      },
    ],
    bestServedWith: 'Warm masala chai or espresso after a spicy North Indian feast.',
    chefSecret:
      'Keeping the ghee at low heat for the first 4 minutes lets the center cook evenly without leaving a hard core.',
  },

  item_el_mango_lassi: {
    famousFrom: 'Amritsar Milk Bars & Konkan Ratnagiri Alphonso Orchards',
    regionTag: 'Punjab & Konkan',
    heritageStory:
      'Combining Punjab’s centuries-old clay-pot churned dahi ("Madhani Lassi") with Maharashtra’s prized Ratnagiri Alphonso mangoes, this golden drink is India’s quintessential summer elixir.',
    cookingMethod: 'Hand-Churned Earthenware Curd & Fresh Alphonso Mango Puree',
    aromaNotes: 'Ripe Hapus mango, Kashmiri kesar & freshly ground green cardamom',
    textureNotes: 'Thick, cloud-frothy creaminess poured cold with malai crown',
    spiceCharacter: 'Refreshing fruity tang lifted by floral saffron',
    howItIsMade: [
      {
        title: 'Clay-Pot Overnight Curd Setting',
        detail:
          'Full-cream milk is boiled down slightly and fermented overnight inside porous terracotta matkas that absorb excess water naturally.',
      },
      {
        title: 'Ratnagiri Alphonso Pulp Blending',
        detail:
          'Tree-ripened Alphonso mango pulp is whisked fresh with chilled matka dahi, floral saffron syrup, and a pinch of cardamom.',
      },
      {
        title: 'Wooden Madhani Frothing',
        detail:
          'Hand-churned briskly with crushed ice to build a light airy froth without diluting the rich yogurt body.',
      },
      {
        title: 'Malai & Pistachio Topping',
        detail:
          'Poured into tall chilled brass or glass tumblers topped with cultured malai, mango cubes, and slivered pistachios.',
      },
    ],
    bestServedWith: 'Any spicy tandoori platter, Maharaja Thali, or hot Masala Dosa.',
    chefSecret:
      'A tiny pinch of fragrant green cardamom bridges the bright tartness of dahi with the tropical sweetness of Hapus mango.',
  },

  item_el_rasmalai: {
    famousFrom: 'Bengal & Odisha · Royal Bengali Chhena Patisserie',
    regionTag: 'Bengal',
    heritageStory:
      'Born in the sweet houses of 19th-century Bengal (originally celebrated as "Roshomalai"), delicate sponges of fresh hand-kneaded cottage cheese ("Rosh") float in chilled saffron-scented clotted milk ("Malai").',
    cookingMethod: 'Poached Artisanal Chhena Discs Steeped Overnight in Kesar Rabri',
    aromaNotes: 'Kashmiri saffron, rose petals & roasted green cardamom',
    textureNotes: 'Spongy juicy chhena pillows inside chilled reduced-milk cream',
    spiceCharacter: 'Delicate, milky, floral saffron sweetness',
    howItIsMade: [
      {
        title: 'Fresh Lemon-Curdled Cow Milk Chhena',
        detail:
          'Pure A2 cow milk is curdled gently with diluted lime juice, hung in muslin, and palm-kneaded for 12 minutes into smooth velvet.',
      },
      {
        title: 'Boiling Sugar Syrup Poach',
        detail:
          'Flat chhena discs are dropped into fiercely bubbling light syrup covered tight so trapped steam expands them to twice their size.',
      },
      {
        title: 'Slow-Reduced Kesar Malai',
        detail:
          'Meanwhile, full-cream milk is reduced by half over low heat with saffron threads and cardamom until golden ivory.',
      },
      {
        title: 'Overnight Chilled Steep',
        detail:
          'Warm poached patties are gently pressed dry and submerged in chilled kesar malai for 6 hours to drink in every drop, then crowned with pistachios and rose.',
      },
    ],
    bestServedWith: 'Chilled straight from ceramic bowls at the close of an evening tasting.',
    chefSecret:
      'Only cow milk gives chhena the airy honeycombed sponge needed to soak saffron milk right to the center.',
  },

  item_el_saffron_spritz: {
    famousFrom: 'ÉLÉGANCE Botanical Bar · Inspired by Kashmiri Kahwa & Gondhoraj Citrus',
    regionTag: 'Artisan Bar',
    heritageStory:
      'Created exclusively by our house mixology bar, this jewel-amber zero-proof botanical cooler pairs Kashmiri saffron and elderflower blossom with sparkling mineral bubbles and bright coastal lime.',
    cookingMethod: 'Warm Saffron Steep Chilled & Layered over Botanical Ice',
    aromaNotes: 'Saffron mist, orange blossom, yuzu citrus & fresh rosemary',
    textureNotes: 'Effervescent, silky palate with clean sparkling finish',
    spiceCharacter: 'Bright citrus zest softened by warm floral saffron',
    howItIsMade: [
      {
        title: '4-Hour Saffron Botanical Infusion',
        detail:
          'Pampore saffron threads, dried chamomile, and orange peel steep gently in warm spring water to unlock golden colour and honeyed aroma.',
      },
      {
        title: 'Cold Pressing & Citrus Balancing',
        detail:
          'Pressed Gondhoraj lime juice and French elderflower cordial are balanced against crisp botanical bitters.',
      },
      {
        title: 'Sparkling Build Over Crystal Ice',
        detail:
          'Layered softly over crystal clear hand-cut ice with chilled sparkling tonic.',
      },
      {
        title: 'Torched Rosemary & Citrus Twist',
        detail:
          'Finished with lightly torched rosemary sprig and expressed Seville orange oils along the glass rim.',
      },
    ],
    bestServedWith: 'Starters like Smoky Tandoori Paneer Tikka, Corn Tacos, or Truffle Lasagna.',
    chefSecret:
      'Never shake sparkling saffron—stir once gently from bottom to top so the effervescence carries saffron oils straight to the nose.',
  },

  item_rb_jamun: {
    famousFrom: 'Konkan Coast & Goa · Traditional Kokum Coastal Cooler',
    regionTag: 'Konkan Coast',
    heritageStory:
      'Drawn from the Konkan coast’s centuries-old cooling wisdom, wild sun-dried kokum ("Garcinia indica") delivers ruby tartness that refreshes the palate immediately alongside crushed garden mint and roasted cumin.',
    cookingMethod: '24-Hour Sun-Dried Kokum Steep with Crushed Mint & Kala Namak',
    aromaNotes: 'Fresh garden mint, smoked black salt, roasted jeera & wood smoke',
    textureNotes: 'Crisp, tingling soda fizz with deep berry-tart refreshment',
    spiceCharacter: 'Tangy, salty-sweet and deeply cooling',
    howItIsMade: [
      {
        title: 'Whole Kokum Petal Extraction',
        detail:
          'Sun-dried Ratnagiri kokum petals simmer slowly with crushed cumin and organic jaggery until deep ruby.',
      },
      {
        title: 'Muddled Mint & Kala Namak',
        detail:
          'Fresh mint leaves are gently bruised—never shredded—with Himalayan black salt and lime juice inside a smoked glass.',
      },
      {
        title: 'Chilled Soda Top & Charcoal Smoke',
        detail:
          'Poured over crushed ice with chilled sparkling club soda and kissed with fleeting applewood smoke.',
      },
    ],
    bestServedWith: 'Any spicy grilled platter, Dum Biryani, or Masala Dosa.',
    chefSecret:
      'Kokum naturally aids digestion after rich spiced curries—making it the ideal pairing for tandoori feasts.',
  },

  item_rb_espresso: {
    famousFrom: 'Chikmagalur Estates & Tokyo Kissaten Bars · Modern Craft Cold Brew',
    regionTag: 'Coorg & Tokyo',
    heritageStory:
      'Pairing single-estate washed Arabica beans from Chikmagalur’s misty highlands with Japanese yuzu citrus and sparkling tonic creates an ultra-crisp, dark-amber pick-me-up.',
    cookingMethod: '18-Hour Cold Drip Extraction Over Yuzu & Crisp Quinine Tonic',
    aromaNotes: 'Dark cacao nib, roasted hazelnut & bright yuzu citrus blossom',
    textureNotes: 'Silky espresso crema suspended over crisp sparkling tonic',
    spiceCharacter: 'Bittersweet dark roast lifted by aromatic citrus zest',
    howItIsMade: [
      {
        title: '18-Hour Cold Water Drip',
        detail:
          'Coarse-ground medium-roast Chikmagalur AA beans steep drop-by-drop in filtered ice water for zero bitterness.',
      },
      {
        title: 'Yuzu Marmalade & Tonic Layer',
        detail:
          'Chilled quinine tonic and Japanese yuzu juice fill a crystal highball over a hand-carved ice sphere.',
      },
      {
        title: 'Slow Float Pour',
        detail:
          'Double-strength cold brew floats slowly over the back of a bar spoon to create dramatic two-tone marbling.',
      },
    ],
    bestServedWith: 'Molten Belgian Chocolate Lava or Double Cheddar Brioche Burger.',
    chefSecret:
      'Cold extraction retains espresso’s sweet chocolatey sugars while cutting acidity by over 60%.',
  },

  item_rb_pizza: {
    famousFrom: 'Naples, Campania, Italy · UNESCO-Protected Pizza Napoletana',
    regionTag: 'Naples, Italy',
    heritageStory:
      'Born in 18th-century Naples and immortalized in 1889 in honour of Queen Margherita of Savoy, true Neapolitan Margherita showcases Italy’s tricolour flag in San Marzano red, Fior di Latte white, and sweet basil green.',
    cookingMethod: '48-Hour Cold-Fermented Dough Baked 90 Seconds in 450°C Wood Oven',
    aromaNotes: 'Charred blistered wheat, sweet basil & bubbling mozzarella',
    textureNotes: 'Crisp leopard-spotted cornicione rim with tender fold-soft center',
    spiceCharacter: 'Clean, bright sweet tomato acidity & creamy milk richness',
    howItIsMade: [
      {
        title: '48-Hour Caputo 00 Slow Ferment',
        detail:
          'High-protein Italian Tipo 00 flour hydrates slowly with sea salt and micro-yeast for 48 hours to create light digestible air pockets.',
      },
      {
        title: 'Hand-Pressed San Marzano Sauce',
        detail:
          'Whole peeled San Marzano tomatoes are crushed purely by hand with sea salt—never cooked prior to baking.',
      },
      {
        title: '90-Second Wood-Fired Hearth Bake',
        detail:
          'Stretched by hand, topped with fresh buffalo mozzarella pearls and torn basil, and slid onto blazing 450°C oak hearth stones.',
      },
      {
        title: 'Cold-Pressed EVOO Finish',
        detail:
          'Drizzled straight from the fire with peppery Tuscan extra-virgin olive oil.',
      },
    ],
    bestServedWith: 'Herb-infused chilli oil, garlic knots, and Amber Saffron Botanical Spritz.',
    chefSecret:
      'Never cook the tomato sauce beforehand—it cooks gently right on the dough inside the blazing wood oven to preserve fresh garden brightness.',
  },

  item_rb_pasta: {
    famousFrom: 'Rome, Italy · Classic Via della Scrofa Trattoria Heritage',
    regionTag: 'Rome, Italy',
    heritageStory:
      'Created in Rome in the early 1900s as an ultra-luxurious homage to pure cultured butter and aged Parmigiano-Reggiano, authentic Fettuccine Alfredo uses starchy pasta water instead of heavy thickeners for natural silkiness.',
    cookingMethod: 'Bronze-Die Ribbons Emulsified in Parmigiano Wheel & Truffle Butter',
    aromaNotes: '24-month aged Parmigiano, toasted garlic & crushed black pepper',
    textureNotes: 'Al dente egg ribbons glazed in glossy cheese emulsion',
    spiceCharacter: 'Rich savory umami lifted by freshly cracked Tellicherry pepper',
    howItIsMade: [
      {
        title: 'Al Dente Bronze-Die Simmer',
        detail:
          'Fresh fettuccine ribbons cook in salted boiling water until tender outside with a delicate firm core.',
      },
      {
        title: 'Cultured Herb Butter & Garlic Sweat',
        detail:
          'Minced garlic and fresh thyme gently perfume French butter in a wide copper sauté pan without browning.',
      },
      {
        title: 'Mantecatura Cheese Emulsion',
        detail:
          'Tossed off the heat with finely grated aged Parmigiano-Reggiano and ladles of starchy pasta cooking water until silky.',
      },
      {
        title: 'Truffle & Herb Crown',
        detail:
          'Twirled high into warmed porcelain bowls with extra shaved parmesan petals and cracked black pepper.',
      },
    ],
    bestServedWith: 'Warm rosemary garlic focaccia and Cold Brew Tonic & Yuzu.',
    chefSecret:
      'Adding pasta water off the direct flame prevents Parmigiano from clumping, forging a pure satin sauce.',
  },

  item_el_lasagna: {
    famousFrom: 'Bologna & Emilia-Romagna, Italy · Sunday Nonna Oven Tradition',
    regionTag: 'Emilia-Romagna',
    heritageStory:
      'Rooted in Bologna’s celebratory Sunday tables, Lasagna Al Forno pairs thin pasta sheets, rich slow-reduced tomato-herb sauce, velvety nutmeg béchamel, and aromatic black truffle mushrooms baked until bubbling gold.',
    cookingMethod: 'Six-Layer Cast-Iron Baking Dish Under Bubbling Parmesan Crust',
    aromaNotes: 'Earthy black truffle, nutmeg béchamel & baked blistered cheese',
    textureNotes: 'Crisp caramelized pasta corners over molten creamy layers',
    spiceCharacter: 'Deep roasted garlic, thyme & earthy umami warmth',
    howItIsMade: [
      {
        title: 'Wild Mushroom & Truffle Ragout',
        detail:
          'Portobello and button mushrooms roast with garlic, rosemary, San Marzano tomato passata, and black truffle oil until deeply concentrated.',
      },
      {
        title: 'Silky Nutmeg Béchamel',
        detail:
          'Blonde butter-flour roux whisks seamlessly into warm milk steeped with bay leaf and freshly grated nutmeg.',
      },
      {
        title: 'Architectural Six-Layer Build',
        detail:
          'Alternating ribbons of pasta, ragout, cream, ricotta, and mozzarella stack inside individual stoneware dishes.',
      },
      {
        title: 'Gratin Oven Finish',
        detail:
          'Baked until molten throughout and broiled 3 minutes for crisp toasted Parmigiano lace.',
      },
    ],
    bestServedWith: 'Crisp garden arugula salad and Amber Saffron Botanical Spritz.',
    chefSecret:
      'Resting baked lasagna for 10 minutes before serving lets every creamy layer set cleanly so it cuts like silk.',
  },

  item_rb_burger: {
    famousFrom: 'Coastal Riviera & Modern European Grill Tables',
    regionTag: 'European Continental',
    heritageStory:
      'Seared skin-down in brown butter and thyme until golden and crisp, herb-crusted salmon rests over slow-stirred wild mushroom Arborio risotto finished with blistered heirloom carrots and saffron beurre blanc.',
    cookingMethod: 'Cast-Iron Skin-Crisp Sear & Slow-Stirred Saffron Risotto',
    aromaNotes: 'Browned herb butter, roasted shallots, saffron cream & wild chanterelles',
    textureNotes: 'Crisp seared fillet skin, flaky tender center & velvety risotto',
    spiceCharacter: 'Gentle Tellicherry white pepper, lemon thyme & warm saffron butter',
    howItIsMade: [
      {
        title: 'Fresh Herb & Citrus Cure',
        detail:
          'Fresh fillets are lightly salted with flaky sea salt, grated lemon zest, chopped dill, and thyme 30 minutes prior to searing.',
      },
      {
        title: 'Arborio Stock Folding',
        detail:
          'Aged Arborio rice is toasted with shallots and wild mushrooms, ladled gradually with warm vegetable-herb reduction until al dente.',
      },
      {
        title: 'Cast-Iron Sear & Caramelized Carrots',
        detail:
          'Fillet is seared in clarified butter while heirloom rainbow carrots blister in thyme jus.',
      },
      {
        title: 'Saffron Beurre Blanc Pour',
        detail:
          'Whipped saffron-infused butter emulsion is spooned around the risotto right before leaving the hearth pass.',
      },
    ],
    bestServedWith: 'Crisp herb focaccia and chilled Cold Brew Tonic & Yuzu.',
    chefSecret:
      'Resting the fillet off direct heat for 2 minutes lets natural oils redistribute so the center flakes like silk.',
  },

  item_el_grilled_platter: {
    famousFrom: 'Mediterranean & Provençal Hearth Tables · Herb & Fire Rotisserie',
    regionTag: 'Mediterranean',
    heritageStory:
      'Celebrating sun-kissed Mediterranean coastal grilling, herb-marinated protein or cottage cheese shares the plate with blistered garden courgettes, garlic confit mash, and citrus beurre blanc.',
    cookingMethod: 'Char-Grill Ribbed Hearth with Rosemary-Thyme Butter Basting',
    aromaNotes: 'Charred rosemary, lemon zest, roasted garlic & olive oil',
    textureNotes: 'Distinct char grill marks, succulent meat & velvet potato mash',
    spiceCharacter: 'Bright citrus-herb freshness with cracked black pepper',
    howItIsMade: [
      {
        title: '12-Hour Lemon, Garlic & Herb Marinade',
        detail:
          'Steeped in cold-pressed olive oil, fresh thyme, rosemary needles, lemon rind, and coarse sea salt.',
      },
      {
        title: 'Flame Grill Marks & Butter Basting',
        detail:
          'Seared over cast-iron grill bars rotated at 45 degrees for signature diamond marks while basted with thyme butter.',
      },
      {
        title: 'Blistered Market Vegetables',
        detail:
          'Asparagus, bell peppers, and baby carrots roast rapidly until charred sweet.',
      },
      {
        title: 'Velvet Mash & Jus Plating',
        detail:
          'Arranged beside butter-whipped truffle mash and finished with glossy lemon-herb jus.',
      },
    ],
    bestServedWith: 'Garlic sourdough baguette and Smoked Kokum or Saffron Spritz.',
    chefSecret:
      'Letting grilled cuts rest on a warm wooden rack for 4 minutes relaxes fibers so every slice stays glistening.',
  },

  item_el_hakka_noodles: {
    famousFrom: 'Tangra Chinatown, Kolkata · Iconic Indo-Chinese Wok Heritage',
    regionTag: 'Kolkata Chinatown',
    heritageStory:
      'Forged over a century ago by Hakka Chinese families settling in Kolkata’s Tangra district, Indo-Chinese Hakka Noodles & Manchurian unites intense Cantonese "Wok Hei" (breath of the wok) with bold Indian garlic, green chillies, and soy.',
    cookingMethod: 'Blazing Carbon-Steel Wok Flash-Toss at High Heat',
    aromaNotes: 'Toasted sesame oil, caramelized soy, ginger & green chilli',
    textureNotes: 'Springy non-sticky noodles, crisp julienne veg & saucy dumplings',
    spiceCharacter: 'Savory umami soy punch with fiery green chilli kick',
    howItIsMade: [
      {
        title: 'Al Dente Boil & Cold-Oil Glaze',
        detail:
          'Artisanal wheat noodles boil briefly, rinse cool, and gloss lightly in sesame oil so every strand stays bouncy.',
      },
      {
        title: 'Crisp Vegetable Manchurian Balls',
        detail:
          'Finely shredded cabbage, carrot, ginger, and scallions fry crisp into golden dumplings, then toss in smoky garlic-soy glaze.',
      },
      {
        title: 'White-Hot Carbon-Steel Wok Hei',
        detail:
          'Garlic, ginger, julienned carrots, cabbage, and bell peppers hit smoking oil for 30 seconds before noodles leap through open flame.',
      },
      {
        title: 'Spring Onion & Chilli-Vinegar Finish',
        detail:
          'De-glazed along the hot wok rim with dark fermented soy, white pepper, and crisp green scallion rings.',
      },
    ],
    bestServedWith: 'Chilli-garlic dipping oil, crispy spring rolls, and Kokum Mint Cooler.',
    chefSecret:
      'Sauces are poured down the screaming hot outer edge of the wok rather than straight onto the food—that instant sear creates authentic smoky Wok Hei.',
  },

  item_el_fried_rice: {
    famousFrom: 'Sichuan & East Asian Night Markets · Smoky Burnt Garlic Wok Craft',
    regionTag: 'Asian Wok',
    heritageStory:
      'Taking inspiration from bustling East Asian night-market woks, day-old jasmine rice is transformed into fragrant individual pearls kissed with golden crispy burnt garlic, shiitake mushrooms, and toasted sesame.',
    cookingMethod: 'Overnight-Chilled Jasmine Grains Flash-Seared in Carbon Wok',
    aromaNotes: 'Crispy golden garlic chips, earthy wild mushroom & dark soy',
    textureNotes: 'Dry, bouncy individual rice grains with crisp garlic crackle',
    spiceCharacter: 'Savory roasted garlic umami with gentle white pepper warmth',
    howItIsMade: [
      {
        title: 'Overnight Chilled Jasmine Rice',
        detail:
          'Long-grain jasmine rice steams and dries chilled overnight so each grain separates crisply on high flame.',
      },
      {
        title: 'Slow-Golden Crispy Garlic Chips',
        detail:
          'Thin garlic slices fry gently from cold oil until crisp golden chips and are lifted aside to crown the finished bowl.',
      },
      {
        title: 'Shiitake & High-Flame Rice Toss',
        detail:
          'Wild mushrooms roast quickly with ginger and green beans before rice tumbles cleanly through the smoking wok.',
      },
      {
        title: 'Scallion Oil & Sesame Garnish',
        detail:
          'Seasoned with light soy, white pepper, toasted sesame oil, and showered generously with crisp burnt garlic.',
      },
    ],
    bestServedWith: 'Crispy Vegetable Manchurian, chilli oil, or Thai green curry.',
    chefSecret:
      'Never cook fried rice with fresh wet steamed rice—overnight cooling dries the outer starch so grains dance across the wok instead of clumping.',
  },

  item_el_tacos: {
    famousFrom: 'Oaxaca & Mexico City · Heirloom Masa Street Taqueria',
    regionTag: 'Mexico',
    heritageStory:
      'Rooted in Mexico’s centuries-old nixtamalized corn tortilla craft, our soft stone-pressed tacos crown roasted heirloom corn and ancho-spiced fillings with velvety avocado crema and bright charred tomato-lime salsa.',
    cookingMethod: 'Flat-Top Comal Tortilla Char with Open-Flame Corn Roasting',
    aromaNotes: 'Toasted sweet corn, smoked chipotle, lime zest & fresh cilantro',
    textureNotes: 'Warm supple corn tortillas, crispy charred corn & creamy avocado',
    spiceCharacter: 'Smoky fruity heat balanced by cool creamy lime-avocado',
    howItIsMade: [
      {
        title: 'Comal-Warm Corn Tortillas',
        detail:
          'Artisanal yellow corn tortillas puff gently on a dry cast-iron comal for nutty masa aroma.',
      },
      {
        title: 'Flame-Charred Corn & Chipotle Filling',
        detail:
          'Sweet corn kernels and spiced black beans blister directly over open flame with smoked ancho and chipotle chillies.',
      },
      {
        title: 'Whipped Hass Avocado Crema',
        detail:
          'Ripe avocados whip silky with fresh lime juice, coriander stems, and sea salt.',
      },
      {
        title: 'Pickled Red Onion & Cotija Crumble',
        detail:
          'Finished with magenta lime-pickled onions, crunchy radish discs, and fresh cilantro.',
      },
    ],
    bestServedWith: 'Fire-roasted salsa roja, guacamole, and Amber Saffron Botanical Spritz.',
    chefSecret:
      'Double-heating the tortillas right before plating keeps them supple so they cradle every juicy bite without cracking.',
  },

  item_el_nachos: {
    famousFrom: 'Piedras Negras & Tex-Mex Border Cantinas · 1943 Cantina Classic',
    regionTag: 'Northern Mexico',
    heritageStory:
      'Originated in Piedras Negras just across the Rio Grande in 1943 when Ignacio "Nacho" Anaya created a quick golden tortilla-and-melted-cheese platter, evolved here with flame-roasted quesadillas, charred tomato salsa, and velvety avocado.',
    cookingMethod: 'Kettle-Crisped Stone Corn Chips & Griddle-Seared Cheese Crust',
    aromaNotes: 'Toasted corn masa, smoked paprika, oregano & charred tomato',
    textureNotes: 'Shatter-crisp chips with molten cheddar-monterey stretch',
    spiceCharacter: 'Zesty jalapeño tang balanced by cool sour cream & guacamole',
    howItIsMade: [
      {
        title: 'House Kettle-Crisped Tortilla Triangles',
        detail:
          'Fresh corn masa tortillas are cut into triangles, crisp-fried golden, and tossed immediately with smoked lime salt.',
      },
      {
        title: 'Fire-Roasted Salsa & Black Bean Layer',
        detail:
          'Whole tomatoes, onions, and jalapeños blister under open flame before crushing rustic-style with coriander.',
      },
      {
        title: 'Molten Aged Cheese Blanket',
        detail:
          'Layered with spiced black beans, sweet corn, and shredded cheddar-mozzarella flashed in a hot salamander.',
      },
      {
        title: 'Chunky Guacamole & Quesadilla Wedges',
        detail:
          'Served bubbling alongside crisp folded cheese quesadilla wedges, fresh avocado guacamole, and cool crema.',
      },
    ],
    bestServedWith: 'Smoked Kokum Mint Cooler or sparkling citrus spritzers.',
    chefSecret:
      'Staggering cheese between two layers rather than piling only on top ensures even the bottom chips stay coated and crisp.',
  },

  item_rb_lava: {
    famousFrom: 'New York & Lyon Patisserie Guilds · Warm Molten Chocolate Fondant',
    regionTag: 'French Patisserie',
    heritageStory:
      'Pioneered in French fine dining and famed globally as the ultimate chocolate crescendo, our Molten Lava Cake bakes just long enough to form a delicate truffle-like crust while sealing warm dark liquid ganache at its heart.',
    cookingMethod: 'Precision 11-Minute Convection Bake in Butter-Dusted Copper Ramekins',
    aromaNotes: '70% Belgian single-origin cacao, Madagascar vanilla & warm butter',
    textureNotes: 'Feather-light crisp outer cake bursting into flowing dark ganache',
    spiceCharacter: 'Rich bittersweet chocolate balanced by cold vanilla ice cream',
    howItIsMade: [
      {
        title: '70% Couverture Ganache Melt',
        detail:
          'Belgian dark chocolate couverture melts gently over a double boiler with cultured European butter until mirror-glossy.',
      },
      {
        title: 'Sabayon Egg Ribbon Whip',
        detail:
          'Free-range eggs and demerara sugar ribbon light and airy before folding swiftly into the warm chocolate and cocoa flour.',
      },
      {
        title: 'Timed Precision Bake',
        detail:
          'Poured into cocoa-dusted copper moulds and baked for exactly 11 minutes at 205°C so the rim sets while the heart stays liquid.',
      },
      {
        title: 'Cold Vanilla Bean Quenelle',
        detail:
          'Inverted straight onto chilled porcelain beside a scoop of Madagascar vanilla bean ice cream and dusted with snow cocoa.',
      },
    ],
    bestServedWith: 'Cold Brew Tonic & Yuzu or a double espresso shot.',
    chefSecret:
      'Never bake this ahead of time—each copper mould enters the oven only the moment your order hits the kitchen.',
  },

  /* Hero Featured Drop-Build Dishes (so clicking any hero dish story also reveals full origins & method) */
  'seoul-bibimbap': {
    famousFrom: 'Jeonju & Seoul, South Korea · Dolsot Stone-Pot Heritage',
    regionTag: 'Korea · Chef Drop',
    heritageStory:
      'Celebrated in Jeonju—Korea’s gastronomic capital—Dolsot Bibimbap ("mixed rice in a sizzling stone pot") builds deep crunch along the bottom crust ("nurungji") while marinated bulgogi beef and smoky gochujang fold together tableside.',
    cookingMethod: '280°C Granite Stone Pot Sear with Caramelized Rice Crust',
    aromaNotes: 'Toasted sesame oil, seared soy beef, pickled radish & charred rice',
    textureNotes: 'Crispy golden bottom rice crust, silky egg yolk & tender beef',
    spiceCharacter: 'Sweet-savory fermented gochujang warmth',
    howItIsMade: [
      {
        title: 'Seasoned Namul & Bulgogi Sear',
        detail:
          'Thinly sliced beef marinates in Korean pear juice, soy, and garlic before flash-searing hot beside blanched spinach, bean sprouts, and shiitake.',
      },
      {
        title: 'Sesame-Oiled Granite Stone Pot',
        detail:
          'A hand-carved dolsot granite bowl is preheated blazing hot and brushed with roasted sesame oil so short-grain rice crackles instantly.',
      },
      {
        title: 'Vibrant Mosaic Plating',
        detail:
          'Vegetables, sizzling bulgogi, pickled radishes, and a golden farm yolk crown the rice with house smoky gochujang sauce.',
      },
    ],
    bestServedWith: 'Crisp kimchi, sparkling cold brew yuzu, and extra gochujang glaze.',
    chefSecret:
      'Wait 45 seconds before stirring inside the stone bowl so the bottom layer toasts into crunchy golden nurungji.',
  },

  'seoul-dumplings': {
    famousFrom: 'Seoul & Northern East Asia · Hand-Pleated Bamboo Steamer Craft',
    regionTag: 'East Asia · Chef Drop',
    heritageStory:
      'Hand-pleated fresh every morning following time-honoured Northern dumpling guild techniques, twelve thin-skinned dumplings cradle juicy chive-and-pork broth inside a tiered woven bamboo steamer.',
    cookingMethod: 'Layered Bamboo Basket Gentle Steam Over Aromatic Ginger Broth',
    aromaNotes: 'Fresh garlic chives, toasted sesame & aromatic ginger vinegar',
    textureNotes: 'Silky translucent wrappers bursting with savory hot filling',
    spiceCharacter: 'Delicate savory depth spiked with house chili-soy dipping oil',
    howItIsMade: [
      {
        title: 'Hand-Rolled 18-Fold Wrappers',
        detail:
          'Silky wheat dough circles are rolled whisper-thin at the edges so each dumpling locks 18 crisp hand pleats.',
      },
      {
        title: 'Juicy Chive & Ginger Filling',
        detail:
          'Coarsely minced filling blends with crisp Chinese chives, grated ginger, white pepper, and sesame oil.',
      },
      {
        title: 'Woven Bamboo Steam',
        detail:
          'Arranged over cabbage leaves inside stacked bamboo steamers over rolling ginger steam until glossy and tender.',
      },
    ],
    bestServedWith: 'Black vinegar ginger-chili soy dip and toasted sesame seeds.',
    chefSecret:
      'Folding a tiny cube of rich slow-simmered broth gel inside creates an explosion of hot savoury juice on first bite.',
  },

  'seoul-chicken': {
    famousFrom: 'Seoul Midnight Chicken Streets · Double-Fried Crispy Glaze Craft',
    regionTag: 'Seoul · Chef Drop',
    heritageStory:
      'Famous across Seoul’s vibrant night dining districts, Korean fried chicken earns its glass-thin crunch from a two-stage fry that renders excess fat completely before lacquering pieces in sticky wok-caramelized glaze.',
    cookingMethod: 'Double-Stage Fry & Blazing Skillet Glaze Lacquer',
    aromaNotes: 'Soy garlic caramel, spicy yangnyeom gochujang or honey butter',
    textureNotes: 'Shatter-crisp paper-thin crust that stays crunchy under glaze',
    spiceCharacter: 'Customizable: savory Soy Garlic, fiery Yangnyeom, or sweet Honey Butter',
    howItIsMade: [
      {
        title: 'Light Potato Starch Crisp Batter',
        detail:
          'Juicy cuts tumble in seasoned potato starch instead of heavy flour for an ultra-airy shatteringly light shell.',
      },
      {
        title: 'Two-Temperature Double Fry',
        detail:
          'Fried once gently to cook through, rested on wire racks, then plunged briefly into hot oil to set glass-crisp bubbles.',
      },
      {
        title: 'Skillet Glaze Toss',
        detail:
          'Tossed rapidly inside a hot skillet with your chosen soy-garlic, spicy gochujang yangnyeom, or honey butter reduction and toasted sesame.',
      },
    ],
    bestServedWith: 'Pickled sweet daikon cubes and Cold Brew Tonic & Yuzu.',
    chefSecret:
      'Resting 3 minutes between the first and second fry lets internal steam escape so the crust stays crisp long after glazing.',
  },
};

export function getDishCulinaryStory(
  dish: Pick<EleganceDish, 'id' | 'name' | 'cuisine' | 'categoryName' | 'ingredients' | 'prepMinutes'>
): DishCulinaryStory {
  const direct = DISH_STORIES_BY_ID[dish.id];
  if (direct) return direct;

  const ing = dish.ingredients.length > 0 ? dish.ingredients.join(', ') : 'fresh seasonal herbs & whole spices';
  const cuisine = dish.cuisine || 'Indian';

  const originMap: Record<string, { famousFrom: string; regionTag: string; method: string }> = {
    Indian: {
      famousFrom: 'Royal North & Coastal Heritage Kitchens of India',
      regionTag: 'India',
      method: 'Clay Tandoor & Slow Copper-Handi Tempering',
    },
    Italian: {
      famousFrom: 'Artisanal Trattorias & Wood-Fired Hearths of Italy',
      regionTag: 'Italy',
      method: 'Slow Dough Fermentation & Wood-Fired Oven',
    },
    Chinese: {
      famousFrom: 'Tangra Chinatown & Traditional Carbon-Wok Kitchens',
      regionTag: 'Indo-Chinese',
      method: 'High-Flame Carbon Steel Wok Hei Toss',
    },
    Mexican: {
      famousFrom: 'Oaxaca Street Taquerias & Flame-Roasted Cantinas',
      regionTag: 'Mexico',
      method: 'Cast-Iron Comal Char & Fresh Masa Craft',
    },
    Continental: {
      famousFrom: 'European Bistro Grills & Artisanal Steakhouse Tables',
      regionTag: 'Continental',
      method: 'High-Heat Grill Sear & Herb Butter Basting',
    },
    Desserts: {
      famousFrom: 'Royal Mithai Halwai Guilds & European Patisserie',
      regionTag: 'Patisserie',
      method: 'Slow Milk Reduction & Precision Pastry Craft',
    },
    Beverages: {
      famousFrom: 'Botanical Apothecary Bars & Coastal Estate Orchards',
      regionTag: 'Craft Bar',
      method: 'Slow Cold Steep & Hand-Pressed Citrus',
    },
  };

  const preset = originMap[cuisine] || originMap.Indian;

  return {
    famousFrom: preset.famousFrom,
    regionTag: preset.regionTag,
    heritageStory: `${dish.name} celebrates the classic ${cuisine.toLowerCase()} culinary tradition—crafted from scratch in small batches using ${ing} for deep aroma, authentic texture, and memorable warmth at every table.`,
    cookingMethod: preset.method,
    aromaNotes: `Freshly roasted spices, aromatic herbs & ${dish.ingredients[0] || 'signature reduction'}`,
    textureNotes: 'Balanced contrast of crisp flame-kissed edges and tender rich heart',
    spiceCharacter: 'Layered house seasoning customizable to Mild, Medium, or Hot',
    howItIsMade: [
      {
        title: 'Fresh Mise-en-Place & Seasoning',
        detail: `Our chefs start by prepping ${ing}, stone-grinding whole spices daily to preserve peak essential oils.`,
      },
      {
        title: 'Signature Heat & Technique',
        detail: `Cooked fresh to order using ${preset.method.toLowerCase()} over ~${dish.prepMinutes || 18} minutes for natural caramelized depth.`,
      },
      {
        title: 'Aromatic Tempering & Finish',
        detail: 'Glazed in house reductions, fresh herbs, and warm ghee or extra-virgin oil just seconds before leaving the pass.',
      },
      {
        title: 'Heated Porcelain Plating',
        detail: 'Garnished tableside with signature house accompaniments and balanced acidity.',
      },
    ],
    bestServedWith: 'Pairs effortlessly with fresh artisan breads, house chutneys, or an Amber Saffron Botanical Spritz.',
    chefSecret: 'Every component is prepared fresh to order with zero shortcuts or artificial thickeners—letting whole ingredients lead.',
  };
}
