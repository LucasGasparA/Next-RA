-- CreateTable
CREATE TABLE "Complaint" (
    "id" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "origins" TEXT[],
    "categoria" TEXT,
    "responsavel" TEXT,
    "firstSeen" TIMESTAMP(3) NOT NULL,
    "lastSeen" TIMESTAMP(3) NOT NULL,
    "deactivatedAt" TIMESTAMP(3),

    CONSTRAINT "Complaint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tag" (
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "Tag_pkey" PRIMARY KEY ("name")
);

-- CreateTable
CREATE TABLE "Categoria" (
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "Categoria_pkey" PRIMARY KEY ("name")
);

-- CreateTable
CREATE TABLE "Responsavel" (
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "Responsavel_pkey" PRIMARY KEY ("name")
);

-- CreateTable
CREATE TABLE "CustomStatus" (
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "CustomStatus_pkey" PRIMARY KEY ("name")
);

-- CreateTable
CREATE TABLE "MonthlyOverride" (
    "monthKey" TEXT NOT NULL,
    "sla" TEXT,

    CONSTRAINT "MonthlyOverride_pkey" PRIMARY KEY ("monthKey")
);

-- CreateTable
CREATE TABLE "ArSnapshot" (
    "date" DATE NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "ar" DECIMAL(65,30),
    "ma" DECIMAL(65,30),
    "ir" DECIMAL(65,30),
    "isPct" DECIMAL(65,30),
    "inPct" DECIMAL(65,30),
    "label" TEXT,
    "labelColor" TEXT,
    "windowStart" TEXT,
    "windowEnd" TEXT,
    "nEvaluated" INTEGER,
    "total" INTEGER,

    CONSTRAINT "ArSnapshot_pkey" PRIMARY KEY ("date")
);

-- CreateTable
CREATE TABLE "Setting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "User" (
    "email" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "addedBy" TEXT,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastLogin" TIMESTAMP(3),

    CONSTRAINT "User_pkey" PRIMARY KEY ("email")
);
