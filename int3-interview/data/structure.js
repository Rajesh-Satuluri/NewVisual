// Site structure: modules -> topics -> sections -> question ids (ids never change; progress is keyed by id).
window.INT3_STRUCTURE = {
 "modules": [
  {
   "num": 1,
   "name": "Start Here",
   "topics": [
    {
     "id": "m01-01",
     "icon": "🧭",
     "label": "o9 & Int3 Overview",
     "num": "1.1",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t01-01",
        "t01-04",
        "t01-08",
        "t01-03",
        "t01-06",
        "t01-07",
        "t01-09",
        "t01-10"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t01-02",
        "t01-05"
       ]
      }
     ]
    },
    {
     "id": "m01-02",
     "icon": "🔁",
     "label": "SSIS & SQL → Int3 Translator",
     "num": "1.2",
     "allscen": false,
     "sections": [
      {
       "name": "Architecture & control flow",
       "ids": [
        "t30-01",
        "t30-02",
        "t30-03",
        "t30-04",
        "t30-05",
        "t30-06",
        "t30-07",
        "t30-08",
        "t30-09",
        "t30-10",
        "t17-01",
        "t17-02"
       ]
      },
      {
       "name": "Data flow & transformations",
       "ids": [
        "t30-11",
        "t30-12",
        "t30-13",
        "t30-14",
        "t30-15",
        "t30-16",
        "t30-17",
        "t30-18",
        "t30-19",
        "t30-20"
       ]
      },
      {
       "name": "Storage & SQL habits",
       "ids": [
        "t30-21",
        "t30-22",
        "t30-23",
        "t30-24",
        "t30-25",
        "t30-26",
        "t30-27",
        "t30-28",
        "t30-29",
        "t30-30"
       ]
      },
      {
       "name": "Operations, performance & delivery",
       "ids": [
        "t30-31",
        "t30-32",
        "t30-33",
        "t30-34",
        "t30-35",
        "t30-36",
        "t30-37",
        "t30-38",
        "t30-39",
        "t30-40"
       ]
      },
      {
       "name": "Translate exercises",
       "ids": [
        "t30-41",
        "t30-42",
        "t30-43",
        "t30-44",
        "t30-45",
        "t30-46",
        "t30-47",
        "t30-48",
        "t30-49",
        "t30-50",
        "t17-09",
        "t17-10"
       ]
      }
     ]
    }
   ]
  },
  {
   "num": 2,
   "name": "Int3 Building Blocks",
   "topics": [
    {
     "id": "m02-01",
     "icon": "🧱",
     "label": "Data Stores, Nodes & Pipelines",
     "num": "2.1",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t02-01",
        "t02-02",
        "t02-03",
        "t02-04",
        "t02-05",
        "t02-06",
        "t02-08",
        "t02-11",
        "t02-12",
        "t02-14",
        "t02-13"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t02-10",
        "t02-07",
        "t02-09"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t02-18",
        "t02-15",
        "t02-16",
        "t02-17"
       ]
      }
     ]
    },
    {
     "id": "m02-02",
     "icon": "⚙️",
     "label": "Transformers & Operators",
     "num": "2.2",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t03-01",
        "t03-02",
        "t03-03",
        "t03-05",
        "t03-07",
        "t03-08",
        "t03-10",
        "t03-11"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t03-06",
        "t03-04",
        "t03-12",
        "t03-09"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t03-14",
        "t03-15",
        "t03-13",
        "t03-16"
       ]
      }
     ]
    },
    {
     "id": "m02-03",
     "icon": "🗄️",
     "label": "Data Lake & Delta Tables",
     "num": "2.3",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t08-01",
        "t08-02",
        "t08-03",
        "t08-05",
        "t08-06",
        "t08-08"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t08-04",
        "t08-07"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t08-11",
        "t08-09",
        "t08-10"
       ]
      }
     ]
    }
   ]
  },
  {
   "num": 3,
   "name": "Int3 Runtime & Operations",
   "topics": [
    {
     "id": "m03-01",
     "icon": "🚀",
     "label": "Airflow, Spark & Kubernetes",
     "num": "3.1",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t04-01",
        "t04-07",
        "t04-08",
        "t04-03",
        "t04-09",
        "t04-14",
        "t04-15",
        "t04-17"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t04-02",
        "t04-06",
        "t04-10",
        "t04-18",
        "t04-19",
        "t04-20",
        "t04-21",
        "t04-22",
        "t04-23",
        "t04-26",
        "t04-16",
        "t04-29"
       ]
      },
      {
       "name": "Livy: how PySpark reaches Spark",
       "ids": [
        "t04-31",
        "t04-32",
        "t04-33",
        "t04-34",
        "t04-35",
        "t04-36",
        "t04-37",
        "t04-38",
        "t04-39"
       ]
      },
      {
       "name": "Kubernetes: where the Spark pods run",
       "ids": [
        "t04-49",
        "t04-50",
        "t04-51",
        "t04-52",
        "t04-53",
        "t04-54",
        "t04-55",
        "t04-58"
       ]
      },
      {
       "name": "Spark config: where it lives & how it is chosen",
       "ids": [
        "t04-40",
        "t04-41",
        "t04-42",
        "t04-43",
        "t04-44",
        "t04-45"
       ]
      },
      {
       "name": "Troubleshooting",
       "ids": [
        "t04-04",
        "t04-05",
        "t04-24",
        "t04-25",
        "t04-30"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t04-11",
        "t04-13",
        "t04-12",
        "t04-27",
        "t04-28",
        "t04-46",
        "t04-47",
        "t04-48",
        "t04-56",
        "t04-57"
       ]
      }
     ]
    },
    {
     "id": "m03-02",
     "icon": "🎛️",
     "label": "Parameters, Triggers & Scheduling",
     "num": "3.2",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t05-01",
        "t05-08",
        "t05-03",
        "t05-04",
        "t05-05",
        "t05-12"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t05-02",
        "t05-09",
        "t05-06",
        "t05-11"
       ]
      },
      {
       "name": "Troubleshooting",
       "ids": [
        "t05-10"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t05-15",
        "t05-13",
        "t05-17",
        "t05-14",
        "t05-16"
       ]
      }
     ]
    },
    {
     "id": "m03-03",
     "icon": "🩺",
     "label": "Monitoring, Debugging & Reruns",
     "num": "3.3",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t06-02"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t06-01",
        "t06-05",
        "t06-07",
        "t06-12"
       ]
      },
      {
       "name": "Troubleshooting",
       "ids": [
        "t06-03",
        "t06-04",
        "t06-10",
        "t06-11",
        "t06-06",
        "t06-08",
        "t06-09"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t06-14",
        "t06-13",
        "t06-15",
        "t06-16"
       ]
      }
     ]
    },
    {
     "id": "m03-04",
     "icon": "📦",
     "label": "Packaging, Migration & Backups",
     "num": "3.4",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t07-02",
        "t07-14",
        "t07-03",
        "t07-04",
        "t07-05",
        "t07-17",
        "t07-06",
        "t07-10"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t07-01",
        "t07-15",
        "t07-16",
        "t07-08",
        "t07-09",
        "t07-07"
       ]
      },
      {
       "name": "Hands-on",
       "ids": [
        "t07-18",
        "t07-19",
        "t07-20"
       ]
      },
      {
       "name": "Moving data across environments",
       "ids": [
        "t07-28",
        "t07-29",
        "t07-30",
        "t07-31",
        "t07-32",
        "t07-33"
       ]
      },
      {
       "name": "Troubleshooting",
       "ids": [
        "t07-12",
        "t07-21",
        "t07-22",
        "t07-23",
        "t07-36"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t07-13",
        "t07-11",
        "t07-24",
        "t07-25",
        "t07-26",
        "t07-27",
        "t07-34",
        "t07-35"
       ]
      }
     ]
    },
    {
     "id": "m03-05",
     "icon": "🔑",
     "label": "Integration Security: Credentials & Tenant Access",
     "num": "3.5",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t34-01",
        "t34-02",
        "t34-03",
        "t34-04"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t05-07",
        "t34-06",
        "t15-02"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t34-05",
        "t34-07",
        "t34-08"
       ]
      }
     ]
    },
    {
     "id": "m03-06",
     "icon": "🔎",
     "label": "Reading Logs & Debugging: Basics to Advanced",
     "num": "3.6",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t36-01",
        "t36-02",
        "t36-03",
        "t36-04",
        "t36-05",
        "t36-06"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t36-07",
        "t36-08",
        "t36-09",
        "t36-10",
        "t36-11",
        "t36-12",
        "t36-31",
        "t36-34",
        "t36-35"
       ]
      },
      {
       "name": "Hands-on & coding",
       "ids": [
        "t36-13",
        "t36-14",
        "t36-15",
        "t36-16",
        "t36-17",
        "t36-18"
       ]
      },
      {
       "name": "Troubleshooting",
       "ids": [
        "t36-19",
        "t36-20",
        "t36-21",
        "t36-22",
        "t36-23",
        "t36-24",
        "t36-25",
        "t36-32",
        "t36-36"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t36-26",
        "t36-27",
        "t36-28",
        "t36-29",
        "t36-33",
        "t36-30"
       ]
      }
     ]
    }
   ]
  },
  {
   "num": 4,
   "name": "EKG Framework",
   "topics": [
    {
     "id": "m04-01",
     "icon": "🪜",
     "label": "EKG Layers: RAW, IN, ODM, LSU, LSD",
     "num": "4.1",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t09-01",
        "t09-02",
        "t09-03",
        "t09-04",
        "t09-05",
        "t09-06",
        "t09-07",
        "t09-08",
        "t09-12",
        "t09-09"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t09-13",
        "t09-10",
        "t09-11",
        "t09-14"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t09-16",
        "t09-17",
        "t09-18",
        "t09-15"
       ]
      }
     ]
    },
    {
     "id": "m04-02",
     "icon": "🛠️",
     "label": "EKG Configurator",
     "num": "4.2",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t10-01",
        "t10-05",
        "t10-06",
        "t10-09",
        "t10-13",
        "t10-07",
        "t10-11"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t10-04",
        "t10-08",
        "t10-12",
        "t10-19",
        "t10-18",
        "t10-14"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t10-15",
        "t10-17",
        "t10-16"
       ]
      }
     ]
    },
    {
     "id": "m04-03",
     "icon": "🧪",
     "label": "Validations, User Exits & Errors",
     "num": "4.3",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t11-01",
        "t11-03",
        "t11-04",
        "t11-05",
        "t11-09"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t11-02",
        "t11-07",
        "t11-08"
       ]
      },
      {
       "name": "Hands-on & coding",
       "ids": [
        "t11-06"
       ]
      },
      {
       "name": "Troubleshooting",
       "ids": [
        "t11-10"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t11-13",
        "t11-12",
        "t11-14",
        "t11-11"
       ]
      }
     ]
    },
    {
     "id": "m04-04",
     "icon": "🚚",
     "label": "EKG Deployment Tenant & How It Works With the Configurator",
     "num": "4.4",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t10-02",
        "t37-01",
        "t37-02",
        "t37-03",
        "t37-04",
        "t37-05",
        "t10-03"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t37-06",
        "t10-10",
        "t37-07",
        "t37-08",
        "t37-09",
        "t37-10",
        "t37-11",
        "t37-12"
       ]
      },
      {
       "name": "Change management",
       "ids": [
        "t37-21",
        "t37-13",
        "t37-22",
        "t37-14",
        "t37-15",
        "t37-23",
        "t37-24",
        "t37-16"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t37-17",
        "t37-18",
        "t37-26",
        "t37-19",
        "t37-25",
        "t37-27",
        "t37-28",
        "t37-20"
       ]
      }
     ]
    }
   ]
  },
  {
   "num": 5,
   "name": "Integration Engineering",
   "topics": [
    {
     "id": "m05-01",
     "icon": "🔁",
     "label": "Batch Orchestration Design",
     "num": "5.1",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t12-03",
        "t12-05",
        "t12-08",
        "t12-10",
        "t13-09"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t12-01",
        "t12-07",
        "t12-12",
        "t12-02",
        "t12-04",
        "t12-06",
        "t12-09",
        "t12-11"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t12-16",
        "t12-13",
        "t12-14",
        "t12-15"
       ]
      }
     ]
    },
    {
     "id": "m05-02",
     "icon": "🐍",
     "label": "PySpark, Spark SQL & Python",
     "num": "5.2",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t14-10",
        "t14-12"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t14-01",
        "t14-09"
       ]
      },
      {
       "name": "Hands-on & coding",
       "ids": [
        "t14-02",
        "t14-03",
        "t14-04",
        "t14-05",
        "t14-08",
        "t14-06",
        "t14-11"
       ]
      },
      {
       "name": "Troubleshooting",
       "ids": [
        "t14-07"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t14-13",
        "t14-15",
        "t14-16",
        "t14-14",
        "t14-17"
       ]
      }
     ]
    },
    {
     "id": "m05-03",
     "icon": "🔌",
     "label": "Source & Target Systems",
     "num": "5.3",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t15-03",
        "t15-13"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t15-01",
        "t15-14",
        "t15-15",
        "t15-16",
        "t15-17",
        "t15-18",
        "t15-04",
        "t15-05",
        "t15-06",
        "t15-07",
        "t15-08"
       ]
      },
      {
       "name": "Troubleshooting",
       "ids": [
        "t15-19",
        "t15-20",
        "t15-21"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t15-09",
        "t15-22",
        "t15-23",
        "t15-24",
        "t15-11",
        "t15-12",
        "t15-10"
       ]
      }
     ]
    },
    {
     "id": "m05-04",
     "icon": "🧊",
     "label": "GraphCube Loads & Downloads",
     "num": "5.4",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t13-06",
        "t21-11",
        "t13-08"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t21-12",
        "t13-04",
        "t13-10",
        "t21-10",
        "t22-15"
       ]
      },
      {
       "name": "Troubleshooting",
       "ids": [
        "t21-16",
        "t22-16"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t13-11",
        "t13-12",
        "t13-13",
        "t13-14"
       ]
      }
     ]
    }
   ]
  },
  {
   "num": 6,
   "name": "o9 Model",
   "topics": [
    {
     "id": "m06-01",
     "icon": "🏗️",
     "label": "Model Basics & Tenant Setup",
     "num": "6.1",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t13-01",
        "t21-01",
        "t21-02",
        "t21-13",
        "t21-14"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t21-15"
       ]
      }
     ]
    },
    {
     "id": "m06-02",
     "icon": "📏",
     "label": "Measures & Measure Groups",
     "num": "6.2",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t21-07",
        "t21-08",
        "t21-19",
        "t21-20",
        "t21-23",
        "t21-25",
        "t21-32",
        "t21-09",
        "t21-21",
        "t21-24",
        "t21-26",
        "t21-97",
        "t21-99",
        "t21-100"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t21-17",
        "t21-18",
        "t21-22",
        "t21-98"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t21-36"
       ]
      }
     ]
    },
    {
     "id": "m06-03",
     "icon": "🧭",
     "label": "Dimensions & Hierarchies",
     "num": "6.3",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t21-03",
        "t21-04",
        "t21-05",
        "t21-06",
        "t21-38",
        "t21-39",
        "t21-41",
        "t21-44",
        "t21-45",
        "t21-46",
        "t21-48",
        "t21-50",
        "t21-40"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t21-37"
       ]
      }
     ]
    },
    {
     "id": "m06-04",
     "icon": "👤",
     "label": "Members",
     "num": "6.4",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t21-47",
        "t25-04"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t25-02",
        "t25-03"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t21-51",
        "t21-52",
        "t21-53",
        "t21-54",
        "t21-55",
        "t21-56"
       ]
      }
     ]
    },
    {
     "id": "m06-05",
     "icon": "🗂️",
     "label": "Versions & Scenarios",
     "num": "6.5",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t13-02",
        "t21-57",
        "t21-63",
        "t21-42",
        "t21-58",
        "t21-59",
        "t21-60",
        "t21-61",
        "t21-62",
        "t21-67",
        "t21-71",
        "t21-76"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t21-65"
       ]
      },
      {
       "name": "Hands-on & coding",
       "ids": [
        "t21-64"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t21-72",
        "t21-66",
        "t21-68",
        "t21-69",
        "t21-70",
        "t21-73",
        "t21-74",
        "t21-75"
       ]
      }
     ]
    },
    {
     "id": "m06-06",
     "icon": "🕸️",
     "label": "Graphs & Edges",
     "num": "6.6",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t21-77",
        "t21-78",
        "t21-79",
        "t21-84",
        "t21-86",
        "t21-95",
        "t21-96",
        "t21-82"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t21-83",
        "t21-85",
        "t21-87",
        "t25-18"
       ]
      },
      {
       "name": "Hands-on & coding",
       "ids": [
        "t21-80",
        "t21-81"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t21-89",
        "t21-88",
        "t21-90",
        "t21-91",
        "t21-92",
        "t21-93",
        "t21-94"
       ]
      }
     ]
    },
    {
     "id": "m06-07",
     "icon": "📅",
     "label": "Time Dimension & Rollover",
     "num": "6.7",
     "allscen": false,
     "sections": [
      {
       "name": "The Time dimension",
       "ids": [
        "t35-01",
        "t21-43",
        "t35-02",
        "t35-03",
        "t35-06",
        "t35-04",
        "t35-05",
        "t35-07",
        "t35-10",
        "t35-21",
        "t35-22"
       ]
      },
      {
       "name": "Generating the calendar",
       "ids": [
        "t35-08",
        "t35-09"
       ]
      },
      {
       "name": "Rollover",
       "ids": [
        "t13-07",
        "t35-11",
        "t35-12",
        "t35-14",
        "t35-13"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t35-15",
        "t35-16",
        "t35-17",
        "t35-18",
        "t35-19",
        "t35-20"
       ]
      }
     ]
    }
   ]
  },
  {
   "num": 7,
   "name": "IBPL & Rules",
   "topics": [
    {
     "id": "m07-01",
     "icon": "🔎",
     "label": "IBPL Queries",
     "num": "7.1",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t13-03",
        "t22-03",
        "t22-06",
        "t22-07",
        "t22-12",
        "t22-14",
        "t25-13"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t22-02",
        "t22-11",
        "t25-10",
        "t22-04",
        "t22-05",
        "t22-08",
        "t22-09",
        "t25-11",
        "t25-12",
        "t25-16",
        "t22-17"
       ]
      },
      {
       "name": "Hands-on & coding",
       "ids": [
        "t22-01",
        "t22-10",
        "t22-13"
       ]
      },
      {
       "name": "Troubleshooting",
       "ids": [
        "t25-14"
       ]
      }
     ]
    },
    {
     "id": "m07-02",
     "icon": "🧮",
     "label": "Modifying Data & Scopes",
     "num": "7.2",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t23-01",
        "t25-01",
        "t23-02",
        "t25-08",
        "t23-12",
        "t23-13",
        "t21-35",
        "t23-04",
        "t25-07"
       ]
      },
      {
       "name": "Scope playbook: before and after",
       "ids": [
        "t25-19",
        "t25-20",
        "t25-21",
        "t25-22",
        "t25-23",
        "t25-24",
        "t25-25"
       ]
      },
      {
       "name": "Hands-on & coding",
       "ids": [
        "t23-03",
        "t25-05",
        "t25-09",
        "t25-06",
        "t25-15"
       ]
      },
      {
       "name": "Situations: which scope and why",
       "ids": [
        "t25-26",
        "t25-27",
        "t25-28",
        "t25-29",
        "t25-30",
        "t25-31",
        "t25-32",
        "t25-33",
        "t25-34",
        "t25-35"
       ]
      }
     ]
    },
    {
     "id": "m07-03",
     "icon": "📊",
     "label": "Spreading",
     "num": "7.3",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t23-05",
        "t21-27",
        "t21-29",
        "t23-57",
        "t21-31",
        "t23-06",
        "t21-28",
        "t23-58"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t23-56",
        "t23-59",
        "t23-60"
       ]
      },
      {
       "name": "Hands-on & coding",
       "ids": [
        "t23-07",
        "t23-61",
        "t23-62",
        "t23-63",
        "t23-64"
       ]
      },
      {
       "name": "Troubleshooting",
       "ids": [
        "t21-30",
        "t23-65",
        "t23-66",
        "t23-67"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t23-15",
        "t23-68",
        "t23-69",
        "t23-70",
        "t23-71"
       ]
      }
     ]
    },
    {
     "id": "m07-04",
     "icon": "⚡",
     "label": "Named Sets & Active Rules",
     "num": "7.4",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t23-08",
        "t23-09",
        "t23-18",
        "t23-19",
        "t23-24",
        "t23-10",
        "t23-29",
        "t23-30",
        "t23-35",
        "t23-20",
        "t23-11"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t23-16",
        "t23-26",
        "t23-17",
        "t23-21",
        "t23-27",
        "t23-72"
       ]
      },
      {
       "name": "Hands-on & coding",
       "ids": [
        "t23-31",
        "t23-25"
       ]
      },
      {
       "name": "Troubleshooting",
       "ids": [
        "t23-14"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t23-22",
        "t23-23",
        "t21-33",
        "t23-28",
        "t23-32",
        "t23-33",
        "t23-34"
       ]
      }
     ]
    },
    {
     "id": "m07-05",
     "icon": "🧩",
     "label": "Procedures",
     "num": "7.5",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t23-36",
        "t13-05",
        "t23-40",
        "t23-41",
        "t23-45",
        "t23-49"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t23-37",
        "t23-43",
        "t23-44",
        "t23-42",
        "t23-74"
       ]
      },
      {
       "name": "Hands-on & coding",
       "ids": [
        "t23-38",
        "t23-73",
        "t23-75"
       ]
      },
      {
       "name": "Troubleshooting",
       "ids": [
        "t23-39"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t23-50",
        "t23-54",
        "t23-46",
        "t23-47",
        "t23-48",
        "t23-51",
        "t23-52",
        "t23-53",
        "t23-55"
       ]
      }
     ]
    },
    {
     "id": "m07-06",
     "icon": "🔐",
     "label": "Data Security & Access Control",
     "num": "7.6",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t33-01",
        "t33-03",
        "t33-08",
        "t33-10",
        "t21-34",
        "t33-06",
        "t33-07"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t33-02",
        "t33-09"
       ]
      },
      {
       "name": "Hands-on & coding",
       "ids": [
        "t33-04",
        "t33-05",
        "t28-17",
        "t25-17",
        "t33-13"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t21-49",
        "t28-18",
        "t33-11",
        "t33-12"
       ]
      }
     ]
    }
   ]
  },
  {
   "num": 8,
   "name": "UI & Action Buttons",
   "topics": [
    {
     "id": "m08-01",
     "icon": "🖥️",
     "label": "Widgets, Reports & Dashboards",
     "num": "8.1",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t24-05",
        "t24-03"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t24-01",
        "t24-13",
        "t24-02",
        "t24-04",
        "t24-12"
       ]
      }
     ]
    },
    {
     "id": "m08-02",
     "icon": "🔘",
     "label": "Action Button Concepts",
     "num": "8.2",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t24-06",
        "t24-07",
        "t29-16",
        "t24-08",
        "t26-05",
        "t26-06",
        "t29-29",
        "t26-02",
        "t29-01",
        "t29-02",
        "t24-09",
        "t24-10",
        "t26-09",
        "t29-03"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t26-04",
        "t26-01",
        "t26-03",
        "t24-11",
        "t24-14"
       ]
      },
      {
       "name": "Hands-on & coding",
       "ids": [
        "t29-20",
        "t29-17"
       ]
      }
     ]
    },
    {
     "id": "m08-03",
     "icon": "🛠️",
     "label": "Building Action Buttons",
     "num": "8.3",
     "allscen": false,
     "sections": [
      {
       "name": "How it works",
       "ids": [
        "t26-11",
        "t26-12",
        "t26-14",
        "t26-15",
        "t26-16",
        "t26-07",
        "t26-10",
        "t26-13",
        "t29-05"
       ]
      },
      {
       "name": "Hands-on & coding",
       "ids": [
        "t29-13",
        "t29-15",
        "t29-07",
        "t29-08",
        "t29-09",
        "t29-10",
        "t29-11",
        "t29-12"
       ]
      },
      {
       "name": "Troubleshooting",
       "ids": [
        "t26-08"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t29-14",
        "t29-30"
       ]
      }
     ]
    },
    {
     "id": "m08-04",
     "icon": "🧯",
     "label": "Action Button Support & Errors",
     "num": "8.4",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t26-18"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t29-27"
       ]
      },
      {
       "name": "Troubleshooting",
       "ids": [
        "t26-17"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t29-04",
        "t29-06",
        "t29-18",
        "t29-19",
        "t29-24",
        "t29-21",
        "t29-22",
        "t29-23",
        "t29-25",
        "t29-26",
        "t29-28"
       ]
      }
     ]
    }
   ]
  },
  {
   "num": 9,
   "name": "Python Plugins",
   "topics": [
    {
     "id": "m09-01",
     "icon": "🐍",
     "label": "Plugin Concepts & Setup",
     "num": "9.1",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t32-01",
        "t32-07",
        "t32-10",
        "t32-02",
        "t32-06"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t32-03",
        "t32-04",
        "t32-05",
        "t32-08",
        "t32-09"
       ]
      }
     ]
    },
    {
     "id": "m09-02",
     "icon": "💻",
     "label": "Plugin Coding & Local Debugging",
     "num": "9.2",
     "allscen": false,
     "sections": [
      {
       "name": "Concepts",
       "ids": [
        "t32-18",
        "t32-17"
       ]
      },
      {
       "name": "How it works",
       "ids": [
        "t32-12",
        "t32-13",
        "t32-14",
        "t32-19",
        "t32-20",
        "t32-15",
        "t32-16"
       ]
      },
      {
       "name": "Hands-on & coding",
       "ids": [
        "t32-11"
       ]
      }
     ]
    },
    {
     "id": "m09-03",
     "icon": "🩺",
     "label": "Plugin Troubleshooting",
     "num": "9.3",
     "allscen": false,
     "sections": [
      {
       "name": "Troubleshooting",
       "ids": [
        "t32-21",
        "t32-22",
        "t32-23",
        "t32-29"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t32-28",
        "t32-24",
        "t32-25",
        "t32-26",
        "t32-27",
        "t32-30"
       ]
      }
     ]
    },
    {
     "id": "m09-04",
     "icon": "🧩",
     "label": "Plugin Scenarios",
     "num": "9.4",
     "allscen": false,
     "sections": [
      {
       "name": "Scenarios",
       "ids": [
        "t32-31",
        "t32-32",
        "t32-33",
        "t32-34",
        "t32-35",
        "t32-36",
        "t32-37",
        "t32-38",
        "t32-39",
        "t32-40"
       ]
      }
     ]
    }
   ]
  },
  {
   "num": 10,
   "name": "Coding Labs",
   "topics": [
    {
     "id": "m10-01",
     "icon": "⌨️",
     "label": "IBPL Coding Lab",
     "num": "10.1",
     "allscen": false,
     "sections": [
      {
       "name": "Write queries",
       "ids": [
        "t27-01",
        "t27-02",
        "t27-03",
        "t27-04",
        "t27-05",
        "t27-06",
        "t27-07",
        "t27-08",
        "t27-09",
        "t27-10",
        "t27-11",
        "t27-12",
        "t27-13"
       ]
      },
      {
       "name": "Find the bug & predict",
       "ids": [
        "t27-14",
        "t27-15",
        "t27-16",
        "t27-17",
        "t27-18",
        "t27-19",
        "t27-20"
       ]
      },
      {
       "name": "Read & tune",
       "ids": [
        "t27-21",
        "t27-22"
       ]
      }
     ]
    },
    {
     "id": "m10-02",
     "icon": "🧩",
     "label": "Scopes & Rules Coding Lab",
     "num": "10.2",
     "allscen": false,
     "sections": [
      {
       "name": "Write scopes & rules",
       "ids": [
        "t28-01",
        "t28-02",
        "t28-03",
        "t28-04",
        "t28-06",
        "t28-07",
        "t28-08",
        "t28-09",
        "t28-11",
        "t28-12"
       ]
      },
      {
       "name": "Find the bug",
       "ids": [
        "t28-13",
        "t28-14",
        "t28-15",
        "t28-16"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t28-10"
       ]
      }
     ]
    }
   ]
  },
  {
   "num": 11,
   "name": "Interview Day",
   "topics": [
    {
     "id": "m11-01",
     "icon": "🧩",
     "label": "Scenario & Design Questions",
     "num": "11.1",
     "allscen": true,
     "sections": [
      {
       "name": "Design",
       "ids": [
        "t16-01",
        "t16-06",
        "t16-08",
        "t16-10",
        "t16-12",
        "t16-16",
        "t16-18",
        "t16-19",
        "t16-20",
        "t16-22",
        "t16-24"
       ]
      },
      {
       "name": "Production incidents",
       "ids": [
        "t16-03",
        "t16-04",
        "t16-05",
        "t16-07",
        "t16-13",
        "t16-14",
        "t16-17",
        "t16-21"
       ]
      },
      {
       "name": "Source changes",
       "ids": [
        "t16-02",
        "t16-09",
        "t16-11",
        "t16-15"
       ]
      }
     ]
    },
    {
     "id": "m11-02",
     "icon": "🎤",
     "label": "Behavioural & Your Story",
     "num": "11.2",
     "allscen": false,
     "sections": [
      {
       "name": "Behavioural",
       "ids": [
        "t17-03",
        "t17-04",
        "t17-06",
        "t17-07",
        "t17-08"
       ]
      }
     ]
    }
   ]
  },
  {
   "num": 12,
   "name": "My Project",
   "topics": [
    {
     "id": "m12-01",
     "icon": "🗺️",
     "label": "Project Overview: How to Explain It",
     "num": "12.1",
     "allscen": false,
     "sections": [
      {
       "name": "The pitch",
       "ids": [
        "t18-01",
        "t18-04",
        "t18-03",
        "t18-02",
        "t18-05",
        "t18-06",
        "t18-07",
        "t18-08"
       ]
      },
      {
       "name": "Design & lessons",
       "ids": [
        "t18-09",
        "t18-10",
        "t18-11",
        "t18-12"
       ]
      },
      {
       "name": "Scenarios",
       "ids": [
        "t18-13",
        "t18-14",
        "t18-15"
       ]
      }
     ]
    },
    {
     "id": "m12-02",
     "icon": "🔬",
     "label": "Project Deep Dive",
     "num": "12.2",
     "allscen": false,
     "sections": [
      {
       "name": "Batches & orchestration",
       "ids": [
        "t19-01",
        "t19-02",
        "t19-03",
        "t19-04",
        "t19-05",
        "t19-16",
        "t19-17",
        "t19-20",
        "t19-21",
        "t19-24",
        "t19-26"
       ]
      },
      {
       "name": "Data pull & layers",
       "ids": [
        "t19-06",
        "t19-07",
        "t19-08",
        "t19-09",
        "t19-10",
        "t19-11",
        "t19-12",
        "t19-13"
       ]
      },
      {
       "name": "Post-load & outbound",
       "ids": [
        "t19-14",
        "t19-15",
        "t19-22",
        "t19-23"
       ]
      },
      {
       "name": "Quality, errors & operations",
       "ids": [
        "t19-18",
        "t19-19",
        "t19-25",
        "t19-27",
        "t19-28"
       ]
      }
     ]
    },
    {
     "id": "m12-03",
     "icon": "💻",
     "label": "Project Code Walkthrough",
     "num": "12.3",
     "allscen": false,
     "sections": [
      {
       "name": "Generated ODM code",
       "ids": [
        "t31-01",
        "t31-02",
        "t31-03",
        "t31-04",
        "t31-05",
        "t31-06",
        "t31-07",
        "t31-08",
        "t31-09",
        "t31-10"
       ]
      },
      {
       "name": "Custom project code",
       "ids": [
        "t31-11",
        "t31-12",
        "t31-13",
        "t31-14",
        "t31-15",
        "t31-16",
        "t31-17",
        "t31-18",
        "t31-19",
        "t31-20",
        "t31-28"
       ]
      },
      {
       "name": "Change, debug & review",
       "ids": [
        "t31-21",
        "t31-22",
        "t31-23",
        "t31-24",
        "t31-25",
        "t31-26",
        "t31-27",
        "t31-29",
        "t31-30"
       ]
      }
     ]
    },
    {
     "id": "m12-04",
     "icon": "🚨",
     "label": "Project Incidents & Scenarios",
     "num": "12.4",
     "allscen": true,
     "sections": [
      {
       "name": "Batch & orchestration failures",
       "ids": [
        "t20-01",
        "t20-02",
        "t20-04",
        "t20-07",
        "t20-08",
        "t20-09",
        "t20-14",
        "t20-19",
        "t20-22",
        "t20-23",
        "t20-26",
        "t20-33"
       ]
      },
      {
       "name": "Data issues",
       "ids": [
        "t20-03",
        "t20-05",
        "t20-06",
        "t20-10",
        "t20-12",
        "t20-13",
        "t20-16",
        "t20-17",
        "t20-24",
        "t20-25",
        "t20-28",
        "t20-32",
        "t20-35",
        "t20-36"
       ]
      },
      {
       "name": "Changes & operations",
       "ids": [
        "t20-11",
        "t20-15",
        "t20-18",
        "t20-20",
        "t20-21",
        "t20-27",
        "t20-29",
        "t20-30",
        "t20-31",
        "t20-34"
       ]
      }
     ]
    }
   ]
  }
 ],
 "hidden": {
  "t16-23": "t15-08",
  "t28-05": "t25-06",
  "t17-05": "t18-13"
 },
 "redirect": {
  "t01": "m01-01",
  "t02": "m02-01",
  "t03": "m02-02",
  "t04": "m03-01",
  "t05": "m03-02",
  "t06": "m03-03",
  "t07": "m03-04",
  "t08": "m02-03",
  "t09": "m04-01",
  "t10": "m04-02",
  "t11": "m04-03",
  "t12": "m05-01",
  "t13": "m06-01",
  "t14": "m05-02",
  "t15": "m05-03",
  "t21": "m06-01",
  "t22": "m07-01",
  "t23": "m07-02",
  "t24": "m08-01",
  "t25": "m07-02",
  "t26": "m08-02",
  "t27": "m10-01",
  "t28": "m10-02",
  "t29": "m08-02",
  "t30": "m01-02",
  "t16": "m11-01",
  "t17": "m01-02",
  "t18": "m12-01",
  "t19": "m12-02",
  "t20": "m12-04",
  "t32": "m09-01",
  "t33": "m07-06",
  "t34": "m03-05",
  "t35": "m06-07",
  "t31": "m12-03",
  "t36": "m03-06",
  "t37": "m04-04"
 },
 "translatorTopic": "m01-02"
};
