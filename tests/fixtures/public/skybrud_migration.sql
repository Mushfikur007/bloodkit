ALTER TABLE SkybrudRedirects RENAME TO SkybrudRedirectsOld;
CREATE TABLE SkybrudRedirects
( "Id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT, "Key" TEXT NOT NULL, "RootKey" TEXT NOT NULL, "Url" TEXT COLLATE NOCASE NOT NULL, "QueryString" TEXT COLLATE NOCASE NULL, "DestinationType" TEXT COLLATE NOCASE NOT NULL, "DestinationId" INTEGER NOT NULL, "DestinationKey" TEXT NOT NULL, "DestinationUrl" TEXT COLLATE NOCASE NOT NULL, "DestinationQuery" TEXT COLLATE NOCASE NULL, "DestinationFragment" TEXT COLLATE NOCASE NULL, "DestinationName" TEXT COLLATE NOCASE NULL, "DestinationCulture" TEXT COLLATE NOCASE NULL, "Created" TEXT NOT NULL, "Updated" TEXT NOT NULL, "IsPermanent" INTEGER NOT NULL, "ForwardQueryString" INTEGER NOT NULL
, CONSTRAINT PK_SkybrudRedirects UNIQUE ("Id"));
INSERT INTO [SkybrudRedirects] SELECT * FROM [SkybrudRedirectsOld];
DROP TABLE SkybrudRedirectsOld;
UPDATE [SkybrudRedirects] SET [QueryString] = null WHERE [QueryString] = '';
UPDATE [SkybrudRedirects] SET [DestinationQuery] = null WHERE [DestinationQuery] = '';
UPDATE [SkybrudRedirects] SET [DestinationFragment] = null WHERE [DestinationFragment] = '';
UPDATE [SkybrudRedirects] SET [DestinationCulture] = null WHERE [DestinationCulture] = '';
